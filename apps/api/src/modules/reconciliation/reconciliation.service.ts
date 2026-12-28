import { BadRequestException, ConflictException, Injectable, Logger, NotFoundException } from '@nestjs/common';
import { InjectDataSource, InjectRepository } from '@nestjs/typeorm';
import { DataSource, FindOptionsWhere, In, IsNull, Not, Repository } from 'typeorm';
import { BankStatementLine, type StatementIgnoredReason } from 'src/entities/bank-statement-line.entity';
import { Invoice } from 'src/entities/invoice.entity';
import { Payment } from 'src/entities/payment.entity';
import { Profile } from 'src/entities/profile.entity';
import { PaymentMethod } from 'src/enum/payment-method.enum';
import { PaymentStatus } from 'src/enum/payment-status.enum';
import { ArrearsService } from 'src/modules/invoice/arrears.service';
import { firstPlatformMonth, predatesPlatform } from 'src/modules/invoice/issuing-clock';
import { paymentReference } from 'src/modules/invoice/payment-reference';
import { PaymentService } from 'src/modules/payment/payment.service';
import { smartBillMode } from 'src/modules/smartbill/smartbill.config';
import type { Actor } from 'src/modules/audit/audit.service';
import { parseIsoDate, toIsoDate } from 'src/modules/class-session/class-session.dates';
import { fingerprintLines, parseStatement, StatementFormatError, type StatementParse } from './statement-parser';
import {
    byArrival,
    exceeds,
    isHistory,
    suggestMatches,
    type KnownFamily,
    type MatchConfidence,
    type MatchContext,
    type MatchSuggestion,
    type OpenInvoice,
    type StatementLineForMatching,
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
    /** Whether the export said which account it came from, so the whole account can be set aside. */
    hasAccount: boolean;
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
        hasAccount: line.payerIban !== null,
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
 * from then on. An undone payment takes that back until the next one is confirmed. The line becomes a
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

        const settled = await this.settleImported(new Set(insertedIds), userId, actor);

        return {
            credits: parsed.lines.length,
            imported: insertedIds.length,
            duplicates: parsed.lines.length - insertedIds.length,
            debits: parsed.debits,
            unreadable: parsed.unreadable,
            columns: parsed.columns,
            ...settled,
        };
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
        for (const line of [...left].sort(byArrival)) {
            const suggestion = suggestions.get(line.id);
            if (!imported.has(line.id) || suggestion?.confidence !== 'account' || !suggestion.sure) continue;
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
            // A line whose payment somebody reversed goes back to a person, never to the one press:
            // what proposed it proposes the same match somebody just undid.
            const sure = suggestion?.sure === true && !line.payment;
            if (sure) sureCount++;
            return {
                ...viewOf(line),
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

        return { counts: { waiting: waitingCount, matched: matchedCount, ignored: ignoredCount }, sureCount, lines: views };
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

            // A transfer the office already recorded as announced, for exactly this sum, is this money
            // arriving: it is confirmed, not recorded a second time beside it — E16/S6. Recorded
            // again, the invoice would read paid twice over while the announced row sat in the
            // register forever, waiting for money that had come.
            const announced = await manager.findOne(Payment, {
                where: { invoice: { id: invoiceId }, status: PaymentStatus.INITIATED, method: PaymentMethod.BANK_TRANSFER, amount: line.amount },
                order: { id: 'ASC' },
            });
            const payment = announced
                ? await this.payments.updatePayment(
                      announced.id,
                      {
                          status: PaymentStatus.SUCCEEDED,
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
            await manager.update(BankStatementLine, line.id, { payment: { id: payment.id }, automatic, ignoredAt: null, ignoredReason: null });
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
        const [open, families, accounts] = await Promise.all([this.openInvoices(), this.families(), this.familyAccounts()]);
        return { open, families, accounts };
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
     * Whose each account is, read off the lines that became payments. The last word is the newest
     * line's: while the payment recorded from it is undone, the account says nothing.
     */
    private async familyAccounts(): Promise<Map<string, number[]>> {
        const lines = await this.lineRepository.find({
            where: { payerIban: Not(IsNull()), payment: Not(IsNull()) },
            relations: { payment: { invoice: { parent: true } } },
            order: { bookedOn: 'ASC', id: 'ASC' },
        });
        const owners = new Map<string, Set<number>>();
        const undone = new Set<string>();
        for (const { payerIban, payment } of lines) {
            if (!payerIban || !payment?.invoice?.parent) continue;
            if (NOT_MONEY.includes(payment.status)) {
                undone.add(payerIban);
                continue;
            }
            undone.delete(payerIban);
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
     * function the email and the portal print it with, and the family's two names apart.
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
                    outstanding: row.outstanding,
                    reference: paymentReference(invoice, mode),
                    family: { parentId: invoice.parent.id, firstName: invoice.parent.firstName ?? '', lastName: invoice.parent.lastName ?? '' },
                },
            ];
        });
    }
}
