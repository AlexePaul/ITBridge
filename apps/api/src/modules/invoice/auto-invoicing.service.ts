import { Injectable, Logger } from '@nestjs/common';
import { InjectDataSource, InjectRepository } from '@nestjs/typeorm';
import { DataSource, Repository } from 'typeorm';
import { BillingSettings } from 'src/entities/billing-settings.entity';
import { AuditAction } from 'src/enum/audit-action.enum';
import { schoolDay } from 'src/common/school-clock';
import { countOf } from 'src/common/romanian-count';
import { addDays, parseIsoDate, toIsoDate } from 'src/modules/class-session/class-session.dates';
import { AuditService, type Actor } from 'src/modules/audit/audit.service';
import { SYSTEM_ACTOR } from 'src/modules/audit/actor';
import { OutboxService } from 'src/modules/mail/outbox.service';
import { officeAddress } from 'src/modules/mail/office-address';
import { PushService } from 'src/modules/push/push.service';
import { smartBillMode, type SmartBillMode } from 'src/modules/smartbill/smartbill.config';
import { InvoiceService } from './invoice.service';
import { SmartBillClientService } from './smartbill-client.service';
import { issuingNow } from './issuing-clock';
import { formatLeiRo, romanianMonth } from './money-words';
import { earliestIssueDay, lastTaughtMonth, monthsToCheck, nextMonth, notBeforePlatform, stepFor } from './auto-invoicing.rules';

/** What one morning did. `null` when there was nothing to do. */
export interface AutoInvoicingRun {
    month: string;
    step: 'hold' | 'announce' | 'issue';
    families: number;
    total: number;
    unmarked: number;
}

/** The automation as the invoices screen shows it. */
export interface AutoInvoicingStatus {
    enabled: boolean;
    smartBillMode: SmartBillMode;
    /** The month it is on: the first still to be issued, or the one being taught. */
    month: string;
    state: 'teaching' | 'held' | 'ready' | 'announced';
    /** The morning the invoices leave, as far as it is known. `null` while the month is held. */
    issuesOn: string | null;
    families: number;
    total: number;
    unmarked: { sessionId: number; groupName: string; date: string; startTime: string }[];
    /** Families whose month is only a draft from the rehearsal: nothing leaves until those are deleted. */
    drafts: number;
}

interface Outstanding {
    /** Families whose sum was set by hand the month before, and not on this one. */
    unusual: string[];
    month: string;
    families: number;
    total: number;
    unmarked: AutoInvoicingStatus['unmarked'];
    drafts: number;
}

/**
 * The month's invoices, issued without anybody pressing.
 *
 * It decides *when*, and nothing about *how much*: the amounts, the locks, the rows and the messages
 * to the families are all `InvoiceService.issueFromSessions`, the same door the button uses. Two
 * mornings per month: on the first the office is told what is about to leave, on the second it
 * leaves. A class without a register stops both, because its hour would be missing from every
 * invoice of the group and an invoice that left cannot be corrected here.
 */
@Injectable()
export class AutoInvoicingService {
    private readonly logger = new Logger('AutoInvoicing');
    private readonly recipient = officeAddress();

    constructor(
        @InjectRepository(BillingSettings) private readonly settings: Repository<BillingSettings>,
        @InjectDataSource() private readonly dataSource: DataSource,
        private readonly invoices: InvoiceService,
        private readonly outbox: OutboxService,
        private readonly push: PushService,
        private readonly audit: AuditService,
        private readonly clients: SmartBillClientService,
    ) {}

    async status(): Promise<AutoInvoicingStatus> {
        const today = schoolDay(issuingNow());
        const settings = await this.read();
        const since = settings.autoInvoicing && settings.autoSince ? settings.autoSince : lastTaughtMonth(today);
        const base = { enabled: settings.autoInvoicing, smartBillMode: smartBillMode() };

        for (const month of monthsToCheck(today, since)) {
            const found = await this.outstanding(month);
            if (!found) continue;
            const step = stepFor({
                month,
                unmarked: found.unmarked.length,
                drafts: found.drafts,
                previewMonth: settings.autoPreviewMonth,
                previewDay: settings.autoPreviewDay,
                today,
            });
            if (step === 'hold') return { ...base, ...found, state: 'held', issuesOn: null };
            if (!settings.autoInvoicing) return { ...base, ...found, state: 'ready', issuesOn: null };
            if (settings.autoPreviewMonth !== month || settings.autoPreviewDay === null) return { ...base, ...found, state: 'ready', issuesOn: null };
            const morningAfter = toIsoDate(addDays(parseIsoDate(settings.autoPreviewDay), 1));
            return { ...base, ...found, state: 'announced', issuesOn: morningAfter > today ? morningAfter : today };
        }

        const month = notBeforePlatform(nextMonth(lastTaughtMonth(today)));
        const soFar = (await this.outstanding(month)) ?? { month, families: 0, total: 0, unusual: [], unmarked: [], drafts: 0 };
        const unmarked = soFar.unmarked.filter((session) => session.date < today);
        return { ...base, ...soFar, unmarked, state: 'teaching', issuesOn: earliestIssueDay(month) };
    }

    /**
     * `withTaughtMonth`: also the month already behind, when it still has invoices to issue. Asked of
     * the person, never assumed: that month may have been settled on paper, and the invoice of a
     * family who paid it would be a second one.
     */
    async setEnabled(enabled: boolean, actor: Actor, withTaughtMonth = false): Promise<AutoInvoicingStatus> {
        await this.read();
        await this.dataSource.transaction(async (manager) => {
            const row = await manager.findOneOrFail(BillingSettings, { where: { id: 1 }, lock: { mode: 'pessimistic_write' } });
            if (row.autoInvoicing === enabled) return;
            const taught = lastTaughtMonth(schoolDay(issuingNow()));
            await manager.update(
                BillingSettings,
                { id: 1 },
                {
                    autoInvoicing: enabled,
                    autoSince: enabled ? notBeforePlatform(withTaughtMonth ? taught : nextMonth(taught)) : null,
                    autoPreviewMonth: null,
                    autoPreviewDay: null,
                },
            );
            await this.audit.record(
                {
                    actor,
                    action: AuditAction.UPDATED,
                    entityType: 'BillingSettings',
                    entityId: 1,
                    changes: { autoInvoicing: { from: row.autoInvoicing, to: enabled } },
                },
                manager,
            );
        });
        return this.status();
    }

    /**
     * One morning. The oldest month that can move, moves one step; the ones held are only reported.
     */
    async runFor(now: Date): Promise<AutoInvoicingRun | null> {
        const settings = await this.read();
        if (!settings.autoInvoicing || !settings.autoSince) return null;

        const today = schoolDay(now);
        let held: AutoInvoicingRun | null = null;
        for (const month of monthsToCheck(today, settings.autoSince)) {
            const found = await this.outstanding(month);
            if (!found) {
                await this.forgetPreview(month);
                continue;
            }
            const step = stepFor({
                month,
                unmarked: found.unmarked.length,
                drafts: found.drafts,
                previewMonth: settings.autoPreviewMonth,
                previewDay: settings.autoPreviewDay,
                today,
            });
            const run = { month, step, families: found.families, total: found.total, unmarked: found.unmarked.length };

            if (step === 'hold') {
                // What was announced is no longer what would leave: once whole, it is announced again.
                await this.forgetPreview(month);
                await this.announceHeld(found);
                held ??= run;
                continue;
            }
            if (step === 'announce') {
                await this.announceReady(found, today);
                return run;
            }
            await this.issue(found, today);
            return run;
        }
        return held;
    }

    private async issue(found: Outstanding, today: string): Promise<void> {
        const { issued } = await this.invoices.issueFromSessions({ monthIssued: found.month, dateIssued: today }, SYSTEM_ACTOR);
        this.logger.log(`Issued ${issued.length} invoice(s) for ${found.month} without a press.`);
        if (issued.length === 0) return;
        const total = issued.reduce((sum, invoice) => sum + Number(invoice.amount), 0);
        const month = romanianMonth(found.month);
        const sum = `${countOf(issued.length, 'factură', 'facturi')}, ${formatLeiRo(total)}`;
        const rehearsal = smartBillMode() === 'draft';
        await this.push.notifyOffice({
            title: rehearsal ? `Ciornele pe ${month} sunt gata` : `Facturile pe ${month} au plecat`,
            body: rehearsal ? `${sum}. Familiile nu au primit nimic. Apasă ca să le verifici.` : `${sum}. Apasă ca să le trimiți pe WhatsApp.`,
            url: `/admin/invoices/${found.month}`,
            tag: `auto-invoicing:${found.month}`,
        });
    }

    private async announceReady(found: Outstanding, today: string): Promise<void> {
        const month = romanianMonth(found.month);
        const usual = `${countOf(found.families, 'familie', 'familii')}, ${formatLeiRo(found.total)}.`;
        // The one thing nobody else would catch: a family with a sum of its own, about to be billed the price.
        const summary =
            found.unusual.length === 0
                ? usual
                : `${usual} ${countOf(found.unusual.length, 'familie avea', 'familii aveau')} altă sumă înțeleasă, iar luna asta nu e pusă.`;
        const missing = await this.clients.missing();
        // One write: the month counts as announced only together with the message that announces it.
        await this.dataSource.transaction(async (manager) => {
            await manager.update(BillingSettings, { id: 1 }, { autoPreviewMonth: found.month, autoPreviewDay: today });
            await this.outbox.queue(
                {
                    to: this.recipient,
                    subject: `Mâine pleacă facturile pe ${month}`,
                    bodyText: [
                        `Toate prezențele pe ${month} sunt făcute, deci facturile pleacă singure mâine la 10:00.`,
                        '',
                        summary,
                        // Names in the mail only: the push is read on a locked screen.
                        ...found.unusual.map((name) => `- ${name}`),
                        ...(missing.length > 0
                            ? ['', 'Fără client în SmartBill, factura lor așteaptă până îl pui din Facturi:', ...missing.map((family) => `- ${family.name}`)]
                            : []),
                        '',
                        'Dacă vrei să schimbi ceva, o faci azi din Facturi, „Vezi calculul".',
                    ].join('\n'),
                    dedupeKey: `auto-invoicing:ready:${found.month}:${today}`,
                },
                manager,
            );
        });
        await this.push.notifyOffice({
            title: `Mâine pleacă facturile pe ${month}`,
            body: `${summary}${missing.length > 0 ? ` ${countOf(missing.length, 'părinte', 'părinți')} fără client în SmartBill.` : ''} Apasă ca să verifici.`,
            url: `/admin/invoices/emitere?luna=${found.month}`,
            tag: `auto-invoicing:${found.month}`,
        });
    }

    private async announceHeld(found: Outstanding): Promise<void> {
        const month = romanianMonth(found.month);
        if (found.drafts > 0) {
            await this.push.notifyOffice({
                title: `Facturile pe ${month} așteaptă`,
                body: `Luna are încă ${countOf(found.drafts, 'ciornă', 'ciorne')} de la probă. Apasă ca să le ștergi.`,
                url: `/admin/invoices/${found.month}`,
                tag: `auto-invoicing:${found.month}`,
            });
            await this.outbox.queue({
                to: this.recipient,
                subject: `Facturile pe ${month} așteaptă`,
                bodyText: `Luna are încă ${countOf(found.drafts, 'ciornă', 'ciorne')} de la probă. Le ștergi din Facturi, luna ${month}, „Șterge ciornele lunii". După aceea facturile pleacă singure.`,
                dedupeKey: `auto-invoicing:drafts:${found.month}`,
            });
            return;
        }
        const missing = countOf(found.unmarked.length, 'oră fără prezență', 'ore fără prezență');
        const first = found.unmarked[0];
        // One mail per month: the daily reminder already lists the registers. The phone hears daily.
        await this.outbox.queue({
            to: this.recipient,
            subject: `Facturile pe ${month} așteaptă prezențe`,
            bodyText: [
                `Facturile pe ${month} nu pot pleca încă: ${missing}.`,
                '',
                ...found.unmarked.map((session) => `- ${session.groupName}, ${session.date.split('-').reverse().join('.')}, ${session.startTime.slice(0, 5)}`),
                '',
                'Fă prezența sau anulează ora dacă nu s-a ținut. După aceea pleacă singure.',
            ].join('\n'),
            dedupeKey: `auto-invoicing:held:${found.month}`,
        });
        await this.push.notifyOffice({
            title: `Facturile pe ${month} așteaptă`,
            body: `${missing}. Prima: ${first.groupName}.`,
            url: `/admin/attendance/azi?zi=${first.date}&ora=${first.sessionId}`,
            tag: `auto-invoicing:${found.month}`,
        });
    }

    private async forgetPreview(month: string): Promise<void> {
        await this.settings.update({ id: 1, autoPreviewMonth: month }, { autoPreviewMonth: null, autoPreviewDay: null });
    }

    /** What a taught month still has to issue; `null` when every family has its row. */
    private async outstanding(month: string): Promise<Outstanding | null> {
        const worksheet = await this.invoices.getWorksheet(month);
        const drafts = worksheet.families.filter((family) => family.draft).length;
        const families = worksheet.families.filter((family) => !family.alreadyInvoiced || family.draft);
        if (families.length === 0) return null;
        return {
            month,
            drafts,
            families: families.length,
            unusual: families.filter((family) => family.lastCustom && family.customAmount === null).map((family) => family.parentName),
            total: families.reduce((sum, family) => sum + family.amount, 0),
            unmarked: worksheet.unmarked.map(({ sessionId, groupName, date, startTime }) => ({ sessionId, groupName, date, startTime })),
        };
    }

    /** The one row, written on first read: the migration makes it, but a seed truncates every table. */
    private async read(): Promise<BillingSettings> {
        await this.settings.createQueryBuilder().insert().values({ id: 1 }).orIgnore().execute();
        return this.settings.findOneByOrFail({ id: 1 });
    }
}
