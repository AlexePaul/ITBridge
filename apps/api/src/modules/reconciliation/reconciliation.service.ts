import { BadRequestException, ConflictException, Injectable, Logger, NotFoundException } from '@nestjs/common';
import { InjectDataSource, InjectRepository } from '@nestjs/typeorm';
import { DataSource, FindOptionsWhere, In, IsNull, MoreThanOrEqual, Not, Repository } from 'typeorm';
import { schoolDay } from 'src/common/school-clock';
import { BillingSettings } from 'src/entities/billing-settings.entity';
import { BankStatementLine, type StatementIgnoredReason } from 'src/entities/bank-statement-line.entity';
import { Invoice } from 'src/entities/invoice.entity';
import { Payment } from 'src/entities/payment.entity';
import { Profile } from 'src/entities/profile.entity';
import { PaymentMethod } from 'src/enum/payment-method.enum';
import { PaymentStatus } from 'src/enum/payment-status.enum';
import { restIsAnnounced } from 'src/modules/invoice/arrears.rules';
import { ArrearsService, type ArrearsRow } from 'src/modules/invoice/arrears.service';
import { firstPlatformMonth, predatesPlatform } from 'src/modules/invoice/issuing-clock';
import { paymentReference } from 'src/modules/invoice/payment-reference';
import { PaymentService } from 'src/modules/payment/payment.service';
import { smartBillMode } from 'src/modules/smartbill/smartbill.config';
import type { Actor } from 'src/modules/audit/audit.service';
import { parseIsoDate, toIsoDate } from 'src/modules/class-session/class-session.dates';
import { statementCovers } from './statement-coverage.rules';
import { fingerprintLines, parseStatement, StatementFormatError, type StatementParse } from './statement-parser';
import {
    byArrival,
    exceeds,
    isHistory,
    isSameSum,
    suggestMatches,
    type KnownFamily,
    type MatchConfidence,
    type MatchContext,
    type MatchSuggestion,
    type OpenInvoice,
    type SettledInvoice,
    type StatementLineForMatching,
    type TypedTransfer,
} from './statement-matching.rules';

export interface StatementImportResult {
    /** Incoming lines the file holds. */
    credits: number;
    imported: number;
    /** Lines an earlier import already brought in: the same line is never added twice. */
    duplicates: number;
    /** Outgoing lines, set aside. */
    debits: number;
    unreadable: StatementParse['unreadable'];
    columns: StatementParse['columns'];
    /** Of the imported lines: recorded with nobody pressing anything — a known account, the sum it owed. */
    recorded: number;
    /** Set aside: older than the first invoice the platform issued. */
    history: number;
    /** Set aside: from an account somebody said is not a family's. */
    fromSetAsideAccounts: number;
    /** The last day the file speaks about. */
    through: string | null;
}

export type StatementLineState = 'waiting' | 'matched' | 'ignored';

export interface StatementLineSuggestion {
    invoiceId: number;
    confidence: MatchConfidence;
    /** Among what the one press confirms. */
    sure: boolean;
    overpays: boolean;
    /** Overpays only because lines above it on the same invoice already cover the rest — `suggestMatches`. */
    coveredByEarlierLines: boolean;
    /** The office already typed in a transfer of this sum around this day. */
    alreadyTyped: boolean;
    familyName: string;
    monthIssued: string;
    /** The words the family was asked to write on the transfer (`payment-reference.ts`), when there are any yet. */
    paymentReference: string | null;
    outstanding: number;
}

export interface StatementLineView {
    id: number;
    bookedOn: string;
    amount: number;
    description: string;
    counterparty: string | null;
    bankReference: string | null;
    state: StatementLineState;
    /** Recorded at import by itself. */
    automatic: boolean;
    ignoredReason: StatementIgnoredReason | null;
    /** Whether everything from its account can be set aside: the export said which, and no family pays from it. */
    canSetAccountAside: boolean;
    importedAt: string;
    /** For a waiting line: the invoice it probably pays, or nothing a rule would stand behind. */
    suggestion: StatementLineSuggestion | null;
    /** For a matched line: the payment it became. */
    payment: { id: number; invoiceId: number; familyName: string; monthIssued: string; status: PaymentStatus } | null;
}

export interface StatementLinesPage {
    counts: Record<StatementLineState, number>;
    /** What one press confirms: `MatchSuggestion.sure`, less the lines somebody already undid. */
    sureCount: number;
    /** The last day the statements loaded so far speak about; `null` before the first one. */
    through: string | null;
    lines: StatementLineView[];
}

/**
 * A payment that is money. A line whose payment was reversed or failed is not paid by anything, so it
 * waits for a person again (QA of 26 September 2026): it read "Înregistrate" with no sign of the
 * reversal while the invoice was back in arrears, and could not be matched again.
 */
const MONEY = [PaymentStatus.SUCCEEDED, PaymentStatus.INITIATED];
const NOT_MONEY = [PaymentStatus.REVERSED, PaymentStatus.FAILED];

function stateOf(line: BankStatementLine): StatementLineState {
    if (line.payment && MONEY.includes(line.payment.status)) return 'matched';
    return line.ignoredAt ? 'ignored' : 'waiting';
}

function forMatching(line: BankStatementLine): StatementLineForMatching & { id: number } {
    const { id, amount, description, counterparty, payerIban } = line;
    return { id, bookedOn: toIsoDate(line.bookedOn), amount, description, counterparty, payerIban };
}

function viewOf(line: BankStatementLine): Omit<StatementLineView, 'suggestion'> {
    const parent = line.payment?.invoice.parent;
    return {
        id: line.id,
        bookedOn: toIsoDate(line.bookedOn),
        amount: line.amount,
        description: line.description,
        counterparty: line.counterparty,
        bankReference: line.bankReference,
        state: stateOf(line),
        automatic: line.automatic,
        ignoredReason: line.ignoredReason,
        canSetAccountAside: line.payerIban !== null,
        importedAt: line.importedAt.toISOString(),
        payment: line.payment
            ? {
                  id: line.payment.id,
                  invoiceId: line.payment.invoice.id,
                  familyName: `${parent?.lastName ?? ''} ${parent?.firstName ?? ''}`.trim(),
                  monthIssued: line.payment.invoice.monthIssued,
                  status: line.payment.status,
              }
            : null,
    };
}

/** Matched and ignored lines are history: the most recent ones are enough to look back at. */
const HISTORY_LIMIT = 200;

/**
 * The bank statement half of E16/S8: "import de extras bancar cu potrivire automată după sumă, dată
 * și referință; ce nu se potrivește ajunge într-o coadă pentru decizie umană".
 *
 * **One kind of line records itself**, at import: from an account that has already paid for one
 * family, for the sum one of its invoices is short of. Every other proposal waits for somebody — one
 * line at a time, or all the sure ones with one press —, and the account of a confirmed line is known
 * from then on. An undone payment takes that back until its line is decided again. The line becomes a
 * payment through `PaymentService.createPayment`, the one door money comes in by: the invoice is
 * rederived, the family gets its confirmation and the payment goes to SmartBill, exactly as if it
 * had been typed — "un singur loc de introducere".
 *
 * **What an invoice still owes comes from the arrears list**, not from a query here: "mai are ceva
 * de plată" has one definition (E16/S5), and a second would be the one that disagrees.
 */
@Injectable()
export class ReconciliationService {
    private readonly logger = new Logger('Reconciliation');

    constructor(
        @InjectRepository(BankStatementLine) private readonly lineRepository: Repository<BankStatementLine>,
        @InjectRepository(Profile) private readonly profileRepository: Repository<Profile>,
        @InjectRepository(Invoice) private readonly invoiceRepository: Repository<Invoice>,
        @InjectDataSource() private readonly dataSource: DataSource,
        private readonly arrears: ArrearsService,
        private readonly payments: PaymentService,
    ) {}

    async importStatement(content: string, userId: number | undefined, actor: Actor): Promise<StatementImportResult> {
        let parsed: StatementParse;
        try {
            parsed = parseStatement(content);
        } catch (error: unknown) {
            if (error instanceof StatementFormatError) {
                throw new BadRequestException({ message: error.message, error: 'STATEMENT_UNREADABLE' });
            }
            throw error;
        }

        const fingerprints = fingerprintLines(parsed.lines);
        const rows = parsed.lines.map((line, index) => ({
            fingerprint: fingerprints[index],
            bookedOn: parseIsoDate(line.bookedOn),
            amount: line.amount,
            description: line.description.slice(0, 500),
            counterparty: line.counterparty?.slice(0, 200) ?? null,
            payerIban: line.payerIban,
            bankReference: line.reference?.slice(0, 100) ?? null,
        }));

        let insertedIds: number[] = [];
        if (rows.length > 0) {
            // `ON CONFLICT DO NOTHING`: a line already imported from an overlapping statement is
            // skipped, and `RETURNING` names only the ones that were new.
            const result = await this.lineRepository.createQueryBuilder().insert().into(BankStatementLine).values(rows).orIgnore().returning(['id']).execute();
            insertedIds = (result.raw as { id: number }[]).map((row) => row.id);
        }

        if (parsed.through) await this.extendCoverage(parsed.through);
        const settled = await this.settleImported(new Set(insertedIds), userId, actor);

        return {
            credits: parsed.lines.length,
            imported: insertedIds.length,
            duplicates: parsed.lines.length - insertedIds.length,
            debits: parsed.debits,
            unreadable: parsed.unreadable,
            columns: parsed.columns,
            through: parsed.through,
            ...settled,
        };
    }

    /** The furthest day any statement reached, never past today: a wrong date in a file proves nothing. */
    private async extendCoverage(through: string): Promise<void> {
        const today = schoolDay(new Date());
        await this.dataSource.query(
            `INSERT INTO billing_settings (id, "statementThrough") VALUES (1, $1)
             ON CONFLICT (id) DO UPDATE SET "statementThrough" = GREATEST(billing_settings."statementThrough", EXCLUDED."statementThrough")`,
            [through < today ? through : today],
        );
    }

    /** The last day the statements loaded so far speak about; `null` before the first one. */
    async statementThrough(): Promise<string | null> {
        const row = await this.dataSource.getRepository(BillingSettings).findOneBy({ id: 1 });
        return row?.statementThrough ?? null;
    }

    /** The invoices some waiting line would pay: the money is in, and only the office's press is missing. */
    async invoicesWithProposal(): Promise<Set<number>> {
        const page = await this.lines('waiting');
        return new Set(page.lines.flatMap((line) => (line.suggestion ? [line.suggestion.invoiceId] : [])));
    }

    /**
     * What the bank side asks of the office today: lines to decide, and a statement to load once an
     * invoice is past its term on a day no statement reaches. Handed the arrears list by who has it.
     */
    async officeWork(arrears: ArrearsRow[]): Promise<{ waiting: number; statementNeeded: boolean }> {
        const [waiting, through] = await Promise.all([this.lineRepository.count({ where: this.whereState('waiting') }), this.statementThrough()]);
        const statementNeeded = arrears.some(
            (row) =>
                row.daysOverdue > 0 &&
                !predatesPlatform(row.monthIssued) &&
                !restIsAnnounced(row.outstanding, row.announced) &&
                !statementCovers(through, row.dueOn),
        );
        return { waiting, statementNeeded };
    }

    /**
     * What the import decides by itself, on the new lines only: a line somebody already looked at —
     * one whose payment was deleted, say — is never recorded behind their back.
     */
    private async settleImported(
        imported: Set<number>,
        userId: number | undefined,
        actor: Actor,
    ): Promise<Pick<StatementImportResult, 'recorded' | 'history' | 'fromSetAsideAccounts'>> {
        const settled = { recorded: 0, history: 0, fromSetAsideAccounts: 0 };
        if (imported.size === 0) return settled;

        const context = await this.matchContext();
        const setAsideAccounts = await this.setAsideAccounts();
        const waiting = await this.lineRepository.find({ where: this.whereState('waiting') });
        const history = waiting.filter((line) => imported.has(line.id) && isHistory(forMatching(line), context)).map((line) => line.id);
        const fromAccounts = waiting
            .filter((line) => imported.has(line.id) && !history.includes(line.id) && line.payerIban && setAsideAccounts.has(line.payerIban))
            .map((line) => line.id);
        if (history.length) await this.lineRepository.update({ id: In(history) }, { ignoredAt: new Date(), ignoredReason: 'history' });
        if (fromAccounts.length) await this.lineRepository.update({ id: In(fromAccounts) }, { ignoredAt: new Date(), ignoredReason: 'account' });
        settled.history = history.length;
        settled.fromSetAsideAccounts = fromAccounts.length;

        const left = waiting.filter((line) => !history.includes(line.id) && !fromAccounts.includes(line.id)).map(forMatching);
        const suggestions = suggestMatches(left, context);
        // Money on a draft would keep it from being cleared with its month; a person can still say so.
        const rehearsals = await this.arrears.rehearsals();
        for (const line of [...left].sort(byArrival)) {
            const suggestion = suggestions.get(line.id);
            if (!imported.has(line.id) || suggestion?.confidence !== 'account' || !suggestion.sure) continue;
            if (rehearsals.has(suggestion.invoiceId)) continue;
            try {
                await this.match(line.id, suggestion.invoiceId, userId, actor, false, true);
                settled.recorded++;
            } catch (error: unknown) {
                // It waits for a person, as it would have without the account.
                this.logger.warn(`Statement line ${line.id} could not be recorded by itself: ${error instanceof Error ? error.message : String(error)}`);
            }
        }
        return settled;
    }

    /** `stateOf`, as queries: a reversed or failed payment counts as no payment. */
    private whereState(state: StatementLineState): FindOptionsWhere<BankStatementLine>[] {
        const byState: Record<StatementLineState, FindOptionsWhere<BankStatementLine>[]> = {
            waiting: [
                { payment: IsNull(), ignoredAt: IsNull() },
                { payment: { status: In(NOT_MONEY) }, ignoredAt: IsNull() },
            ],
            matched: [{ payment: { status: In(MONEY) } }],
            ignored: [
                { payment: IsNull(), ignoredAt: Not(IsNull()) },
                { payment: { status: In(NOT_MONEY) }, ignoredAt: Not(IsNull()) },
            ],
        };
        return byState[state];
    }

    async lines(state: StatementLineState = 'waiting'): Promise<StatementLinesPage> {
        const [waitingCount, matchedCount, ignoredCount] = await Promise.all([
            this.lineRepository.count({ where: this.whereState('waiting') }),
            this.lineRepository.count({ where: this.whereState('matched') }),
            this.lineRepository.count({ where: this.whereState('ignored') }),
        ]);

        const through = await this.statementThrough();
        const lines = await this.lineRepository.find({
            where: this.whereState(state),
            relations: { payment: { invoice: { parent: true } } },
            order: { bookedOn: 'DESC', id: 'DESC' },
            ...(state === 'waiting' ? {} : { take: HISTORY_LIMIT }),
        });

        const context = state === 'waiting' && lines.length ? await this.matchContext() : null;
        const openById = new Map((context?.open ?? []).map((invoice) => [invoice.invoiceId, invoice]));
        const suggestions: Map<number, MatchSuggestion | null> = context
            ? suggestMatches(lines.map(forMatching), context)
            : new Map<number, MatchSuggestion | null>();
        let sureCount = 0;

        const views = lines.map((line): StatementLineView => {
            const suggestion = suggestions.get(line.id) ?? null;
            const target = suggestion ? openById.get(suggestion.invoiceId) : undefined;
            // A line whose payment somebody reversed or deleted goes back to a person, never to the one press:
            // what proposed it proposes the same match somebody just undid.
            const sure = suggestion?.sure === true && !line.matchedAt;
            if (sure) sureCount++;
            return {
                ...viewOf(line),
                canSetAccountAside: line.payerIban !== null && !context?.accounts.has(line.payerIban),
                suggestion:
                    suggestion && target
                        ? {
                              ...suggestion,
                              sure,
                              familyName: `${target.family.lastName} ${target.family.firstName}`.trim(),
                              monthIssued: target.monthIssued,
                              paymentReference: target.reference?.text ?? null,
                              outstanding: target.outstanding,
                          }
                        : null,
            };
        });

        return { counts: { waiting: waitingCount, matched: matchedCount, ignored: ignoredCount }, sureCount, through, lines: views };
    }

    /**
     * Records a line as a payment on an invoice, in one transaction with the line's link to it: a
     * payment without its line would be matched a second time, a line without its payment would
     * claim money nobody recorded.
     */
    async match(
        lineId: number,
        invoiceId: number,
        userId: number | undefined,
        actor: Actor,
        acceptOverpayment = false,
        automatic = false,
    ): Promise<StatementLineView> {
        await this.dataSource.transaction(async (manager) => {
            const locked = await manager.findOne(BankStatementLine, { where: { id: lineId }, lock: { mode: 'pessimistic_write' } });
            if (!locked) throw new NotFoundException('Statement line not found');
            const line = await manager.findOneOrFail(BankStatementLine, { where: { id: lineId }, relations: { payment: true } });
            if (line.payment && MONEY.includes(line.payment.status)) {
                throw new ConflictException({
                    message: `Statement line ${lineId} is already recorded as payment ${line.payment.id}.`,
                    error: 'STATEMENT_LINE_ALREADY_MATCHED',
                });
            }

            // What the invoice still owes, read now and under its lock — not the "rest" the page showed.
            // A proposal confirmed from a page opened before the office took the same money in cash
            // recorded a second payment on a paid invoice, 700 on 350, and sent the family two
            // "achitată" receipts (QA of 26 September 2026). More than is owed is the office's
            // decision to make on purpose, not a stale row's.
            if (!acceptOverpayment) {
                const invoice = await manager.findOne(Invoice, { where: { id: invoiceId }, lock: { mode: 'pessimistic_write' } });
                if (!invoice) throw new NotFoundException('Invoice not found');
                const [{ paid }] = await manager.query<{ paid: string }[]>(
                    `SELECT COALESCE(SUM(amount), 0) AS paid FROM payments WHERE invoice_id = $1 AND status = $2`,
                    [invoiceId, PaymentStatus.SUCCEEDED],
                );
                const owed = Math.round((invoice.amount - Number(paid)) * 100) / 100;
                if (exceeds(line.amount, owed)) {
                    throw new ConflictException({
                        message: `Statement line ${lineId} pays ${line.amount} on invoice ${invoiceId}, which has ${owed} left.`,
                        error: 'STATEMENT_LINE_EXCEEDS_REMAINDER',
                    });
                }
            }

            const bookedOn = toIsoDate(line.bookedOn);
            // The bank's own reference and nothing else: the transfer's text goes in the note, which
            // an erasure clears, and not in the reference, where it would outlive the family with
            // their child's name in it — families write names there as often as numbers.
            const reference = line.bankReference?.slice(0, 100) || undefined;
            const note = `Din extrasul bancar, ${bookedOn}: ${line.description}`.slice(0, 500);

            // A transfer the office already recorded as announced, for this sum, is this money
            // arriving: it is confirmed, not recorded a second time beside it — E16/S6. Recorded
            // again, the invoice would read paid twice over while the announced row sat in the
            // register forever, waiting for money that had come.
            // "This sum" as everywhere on this page, so 349,50 confirms the 350 announced — at what the bank says.
            const expected = await manager.find(Payment, {
                where: { invoice: { id: invoiceId }, status: PaymentStatus.INITIATED, method: PaymentMethod.BANK_TRANSFER },
                order: { id: 'ASC' },
            });
            const announced = expected.find((row) => row.amount === line.amount) ?? expected.find((row) => isSameSum(row.amount, line.amount));
            const payment = announced
                ? await this.payments.updatePayment(
                      announced.id,
                      {
                          status: PaymentStatus.SUCCEEDED,
                          amount: line.amount,
                          date: bookedOn,
                          externalReference: announced.externalReference ? undefined : reference,
                          notes: announced.notes ? undefined : note,
                      },
                      actor,
                      manager,
                  )
                : await this.payments.createPayment(
                      {
                          invoiceId,
                          amount: line.amount,
                          method: PaymentMethod.BANK_TRANSFER,
                          status: PaymentStatus.SUCCEEDED,
                          date: bookedOn,
                          externalReference: reference,
                          notes: note,
                      },
                      userId,
                      actor,
                      manager,
                  );
            await manager.update(BankStatementLine, line.id, {
                payment: { id: payment.id },
                matchedAt: new Date(),
                automatic,
                ignoredAt: null,
                ignoredReason: null,
            });
        });
        return this.view(lineId);
    }

    /**
     * Every waiting line whose proposal is sure (`MatchSuggestion.sure`), confirmed with one press. Each line is its own transaction, so one that fails — an invoice that became
     * waived meanwhile — does not take the others back with it.
     */
    async confirmSure(userId: number | undefined, actor: Actor): Promise<{ confirmed: number; failed: number }> {
        const page = await this.lines('waiting');
        let confirmed = 0;
        let failed = 0;
        // Oldest first — the order the sure ones were judged in, each against what the ones before
        // it left. The page lists newest first.
        for (const line of [...page.lines].sort(byArrival)) {
            const suggestion = line.suggestion;
            if (!suggestion?.sure) continue;
            try {
                await this.match(line.id, suggestion.invoiceId, userId, actor);
                confirmed++;
            } catch {
                failed++;
            }
        }
        return { confirmed, failed };
    }

    /**
     * "Not a family paying an invoice" — a refund, a grant, a mistake. Reversible with `reopen`. With
     * `wholeAccount`, everything that comes from the same account from now on is set aside too: the
     * owner putting money into the company.
     */
    async ignore(lineId: number, wholeAccount = false): Promise<StatementLineView> {
        await this.setIgnored(lineId, wholeAccount ? 'account' : 'line');
        return this.view(lineId);
    }

    async reopen(lineId: number): Promise<StatementLineView> {
        await this.setIgnored(lineId, null);
        return this.view(lineId);
    }

    private async setIgnored(lineId: number, reason: StatementIgnoredReason | null): Promise<void> {
        await this.dataSource.transaction(async (manager) => {
            const locked = await manager.findOne(BankStatementLine, { where: { id: lineId }, lock: { mode: 'pessimistic_write' } });
            if (!locked) throw new NotFoundException('Statement line not found');
            const line = await manager.findOneOrFail(BankStatementLine, { where: { id: lineId }, relations: { payment: true } });
            if (line.payment && MONEY.includes(line.payment.status)) {
                throw new ConflictException({
                    message: `Statement line ${lineId} is already recorded as payment ${line.payment.id}.`,
                    error: 'STATEMENT_LINE_ALREADY_MATCHED',
                });
            }
            if (line.payerIban && reason === 'account') {
                // The other lines of the account that still wait are the same answer.
                await manager.update(
                    BankStatementLine,
                    { payerIban: line.payerIban, payment: IsNull(), ignoredAt: IsNull() },
                    { ignoredAt: new Date(), ignoredReason: reason },
                );
            }
            if (line.payerIban && reason === null && line.ignoredReason === 'account') {
                // Brought back, the account is a family's again: its other lines stay where they are.
                await manager.update(BankStatementLine, { payerIban: line.payerIban, ignoredReason: 'account' }, { ignoredReason: 'line' });
            }
            await manager.update(BankStatementLine, line.id, { ignoredAt: reason ? new Date() : null, ignoredReason: reason });
        });
    }

    private async view(lineId: number): Promise<StatementLineView> {
        const line = await this.lineRepository.findOneOrFail({ where: { id: lineId }, relations: { payment: { invoice: { parent: true } } } });
        return { ...viewOf(line), suggestion: null };
    }

    private async matchContext(): Promise<MatchContext> {
        const open = await this.openInvoices();
        const [settled, typed, families, accounts] = await Promise.all([
            this.settledInvoices(open.map((invoice) => invoice.invoiceId)),
            this.typedTransfers(),
            this.families(),
            this.familyAccounts(),
        ]);
        return { open, settled, typed, families, accounts };
    }

    /** What the platform billed and is not waiting for: a line quoting one of these is not about an open one. */
    private async settledInvoices(openIds: number[]): Promise<SettledInvoice[]> {
        const invoices = await this.invoiceRepository.find({
            where: { monthIssued: MoreThanOrEqual(firstPlatformMonth()), ...(openIds.length ? { id: Not(In(openIds)) } : {}) },
            relations: { parent: true },
        });
        const mode = smartBillMode();
        return invoices.flatMap((invoice) => (invoice.parent ? [{ parentId: invoice.parent.id, reference: paymentReference(invoice, mode) }] : []));
    }

    /** Transfers somebody typed in with no line behind them: the bank is about to say the same thing again. */
    private async typedTransfers(): Promise<TypedTransfer[]> {
        const rows = await this.dataSource.query<{ parentId: number; amount: string; date: string }[]>(
            `SELECT i.parent_id AS "parentId", p.amount, to_char(p.date, 'YYYY-MM-DD') AS date
               FROM payments p JOIN invoices i ON i.id = p.invoice_id
              WHERE p.status = $1 AND p.method = $2 AND i."monthIssued" >= $3
                AND NOT EXISTS (SELECT 1 FROM bank_statement_lines l WHERE l.payment_id = p.id)`,
            [PaymentStatus.SUCCEEDED, PaymentMethod.BANK_TRANSFER, firstPlatformMonth()],
        );
        return rows.map((row) => ({ parentId: row.parentId, amount: Number(row.amount), date: row.date }));
    }

    /** Everybody a transfer could name, and the day the platform started billing each family. */
    private async families(): Promise<KnownFamily[]> {
        const [profiles, firsts] = await Promise.all([
            this.profileRepository.find({ where: { erasedAt: IsNull() }, relations: { children: true } }),
            // The earlier of the two days: an invoice that waited for its SmartBill client carries the
            // day it left, not the day the family was billed.
            this.dataSource.query<{ parentId: number; first: string }[]>(
                `SELECT parent_id AS "parentId", to_char(MIN(LEAST("dateIssued"::date, "createdAt"::date)), 'YYYY-MM-DD') AS first
                   FROM invoices WHERE "monthIssued" >= $1 GROUP BY parent_id`,
                [firstPlatformMonth()],
            ),
        ]);
        const firstByParent = new Map(firsts.map((row) => [row.parentId, row.first]));
        const name = (firstName: string | null | undefined, lastName: string | null | undefined) => ({ firstName: firstName ?? '', lastName: lastName ?? '' });
        return profiles.map((profile) => ({
            parentId: profile.id,
            parents: [name(profile.firstName, profile.lastName), name(profile.secondFirstName, profile.secondLastName)],
            children: profile.children.map((child) => name(child.firstName, child.lastName)),
            firstInvoiceOn: firstByParent.get(profile.id) ?? null,
        }));
    }

    /**
     * Whose each account is, read off the lines that became payments. While one of its lines had its
     * match undone and nobody has decided it again, the account says nothing.
     */
    private async familyAccounts(): Promise<Map<string, number[]>> {
        const lines = await this.lineRepository.find({
            where: { payerIban: Not(IsNull()), matchedAt: Not(IsNull()) },
            relations: { payment: { invoice: { parent: true } } },
        });
        const owners = new Map<string, Set<number>>();
        const undone = new Set<string>();
        for (const line of lines) {
            const { payerIban, payment } = line;
            if (!payerIban) continue;
            const state = stateOf(line);
            if (state === 'waiting') undone.add(payerIban);
            if (state !== 'matched' || !payment?.invoice?.parent) continue;
            owners.set(payerIban, (owners.get(payerIban) ?? new Set()).add(payment.invoice.parent.id));
        }
        return new Map([...owners].filter(([iban]) => !undone.has(iban)).map(([iban, parents]) => [iban, [...parents]]));
    }

    private async setAsideAccounts(): Promise<Set<string>> {
        const lines = await this.lineRepository.find({ where: { ignoredReason: 'account', payerIban: Not(IsNull()) }, select: { id: true, payerIban: true } });
        return new Set(lines.flatMap((line) => (line.payerIban ? [line.payerIban] : [])));
    }

    /**
     * The invoices a line can pay: the arrears list — the one definition of "still owes something"
     * — with what matching also needs: the reference the family was asked to write, from the one
     * function the email and the invoice page print it with, and the family's two names apart.
     */
    private async openInvoices(): Promise<OpenInvoice[]> {
        // The test invoice sits on a month the platform does not bill: no family ever pays it.
        const owing = (await this.arrears.list()).filter((row) => !predatesPlatform(row.monthIssued));
        if (owing.length === 0) return [];
        const invoices = await this.invoiceRepository.find({ where: { id: In(owing.map((row) => row.invoiceId)) }, relations: { parent: true } });
        const byId = new Map(invoices.map((invoice) => [invoice.id, invoice]));
        const mode = smartBillMode();
        return owing.flatMap((row) => {
            const invoice = byId.get(row.invoiceId);
            if (!invoice?.parent) return [];
            return [
                {
                    invoiceId: row.invoiceId,
                    monthIssued: row.monthIssued,
                    // As `firstInvoiceOn` below: `dateIssued` moves when an invoice waits for its client.
                    issuedOn: [toIsoDate(invoice.dateIssued), schoolDay(invoice.createdAt)].sort()[0],
                    outstanding: row.outstanding,
                    reference: paymentReference(invoice, mode),
                    family: { parentId: invoice.parent.id, firstName: invoice.parent.firstName ?? '', lastName: invoice.parent.lastName ?? '' },
                },
            ];
        });
    }
}
