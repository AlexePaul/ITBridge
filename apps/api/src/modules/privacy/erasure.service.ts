import { ConflictException, Injectable, Logger, NotFoundException } from '@nestjs/common';
import { InjectDataSource, InjectRepository } from '@nestjs/typeorm';
import { DataSource, EntityManager, In, IsNull, Not, Repository } from 'typeorm';
import { Profile } from 'src/entities/profile.entity';
import { Child } from 'src/entities/child.entity';
import { FamilyMonthAmount } from 'src/entities/family-month-amount.entity';
import { Discount } from 'src/entities/discount.entity';
import { FISCAL_WORK_OUTSTANDING, Invoice } from 'src/entities/invoice.entity';
import { Payment } from 'src/entities/payment.entity';
import { BankStatementLine } from 'src/entities/bank-statement-line.entity';
import { Lead } from 'src/entities/lead.entity';
import { Project } from 'src/entities/project.entity';
import { OutboxMessage } from 'src/entities/outbox-message.entity';
import { User } from 'src/entities/user.entity';
import { AccountClaim } from 'src/entities/account-claim.entity';
import { AuditAction } from 'src/enum/audit-action.enum';
import { AuditService, type Actor } from 'src/modules/audit/audit.service';
import { S3Service } from 'src/modules/storage/s3.service';
import { EnrollmentService } from 'src/modules/enrollment/enrollment.service';
import { projectFileKey, projectThumbnailKey } from 'src/modules/project/project.keys';
import { ERASED_STATEMENT_TEXT, erasedProfileFields, isErased } from './erasure.rules';
import { accountsOnlyOfFamily, leadsOfFamily, messagesOfFamily, vouchedAddresses } from './family-rows';
import { PublicationConsentService } from './publication-consent.service';

/**
 * Who the erasure is for, as the trail tells it afterwards — the one sentence a reader of "profile
 * 412 was erased" needs. The family asking (E07/S4) and the calendar (E22/S3) run the same erasure;
 * only the reason differs, and the reason is what somebody will want to know.
 */
export type ErasureReason = 'request' | 'withdrawal_term' | 'enquiry_term';

const ERASURE_NOTES: Record<ErasureReason, string> = {
    request: 'ștergere la cererea familiei',
    withdrawal_term: 'ștergere la termen, după retragerea familiei',
    enquiry_term: 'ștergere la termen: cerere de probă fără înscriere',
};

/**
 * How a request the office writes down reached it. Terms §17 and the privacy notice §8 send families
 * to the school by phone or email as well as to the portal, and a family with no account has no
 * other door — so the office records the request on its behalf and the queue takes it from there.
 */
export type ErasureRequestChannel = 'phone' | 'email' | 'in_person';

export const ERASURE_REQUEST_CHANNELS: readonly ErasureRequestChannel[] = ['phone', 'email', 'in_person'];

const CHANNEL_NOTES: Record<ErasureRequestChannel, string> = {
    phone: 'telefon',
    email: 'email',
    in_person: 'la birou',
};

export interface ErasureReport {
    profileId: number;
    childrenRemoved: number;
    leadsRemoved: number;
    discountsRemoved: number;
    messagesRemoved: number;
    invoicesKept: number;
    accountRemoved: boolean;
    /** Objects removed from the bucket: the children's own files and their thumbnails. */
    filesRemoved: number;
}

/**
 * Erasure on request — E07 S4, the second flow.
 *
 * **This is not E04 S5.** That story's „retras" state is a reversible thing an admin applies when a
 * family stops coming; this is the right a family exercises, and it cuts through any such state and
 * really deletes. The two are named apart on purpose, because a soft delete that answers to the
 * word "erasure" is how a platform ends up telling a family their data is gone while it is not.
 *
 * **The profile row survives, emptied.** `Invoice.parent` is `CASCADE`, so deleting the row would
 * take the accounting evidence with it — and E04 S5 decided the platform keeps the evidence of what
 * a family paid even though the fiscal document is SmartBill's. So the row stays as a shell and
 * everything that could identify anybody leaves it.
 *
 * **The cascades do most of the work, and that is the point.** Deleting a `Child` takes its
 * enrolments, attendance, announced absences, waitlist entries, session-count overrides, projects
 * and publication consents with it, because every one of those declares `onDelete: 'CASCADE'` on
 * the child. Deleting the
 * `User` takes the sessions, the e-mail confirmations and the document acceptances. What is left
 * over is exactly what this service has to say out loud, and there are five such things:
 *
 * - **Leads keep their own copies of the names.** `Lead.child` is `SET NULL`, and the row carries
 *   `childFirstName`, `childLastName` and `childBirthDate` written from a public form. Deleting the
 *   child would leave all three sitting in `leads`. They are matched by address as well as by the
 *   link, because a lead an admin typed in from a phone call has no link at all — `leadsOfFamily`
 *   holds the rule, and `ExportService` reads it too, so the two flows cannot come to disagree
 *   about which rows are a family's.
 * - **The outbox has no relation to a profile.** It is shared and it also writes to the office, so
 *   its rows are found by address — which is what the data inventory says E07 S4 would have to do.
 *   In both cases **only an address the family vouched for** (`vouchedAddresses`): a number or a
 *   mailbox typed into a profile is somebody else's as often as it is theirs, and here a wrong
 *   match deletes it.
 * - **A payment's `notes` is free text an admin wrote about a family**, on a row that is kept. The
 *   figures stay because they are the accounting record; the sentence does not.
 * - **A bank statement line keeps the payer's name and the transfer's text** (E16/S8), on a row
 *   that is kept for the same reason the payment is. Both go: the name, because it would put a
 *   name back on an emptied profile one join away; the text, because families write their child's
 *   name there as often as the invoice number. The figures and the bank's own reference stay —
 *   the reference is how the accountant finds the line in the bank's statement, which is the
 *   accounting record this copy was only ever a working copy of. So does the fingerprint, and it
 *   has to: it is what makes the same statement imported again a duplicate, and without it the
 *   next import would bring the name back as a fresh line waiting to be matched.
 * - **Discounts go.** The epic keeps invoices and nothing else, and a discount row names the reason
 *   a particular family was charged less. The invoice already carries the number.
 *
 * **The bucket is emptied too**, after the transaction commits rather than inside it: object
 * storage has no rollback, so deleting a child's work and then failing the transaction would
 * destroy files belonging to a family still on file. The keys are read *before* the rows go,
 * because they are derived from identifiers and there is no way to work them out afterwards.
 * Invoice PDFs stay, with the invoices.
 *
 * **What this cannot reach**, and it is written here rather than discovered later: a stray file the
 * agent could not attribute (`unassigned_files`) may carry a child's name in its path, and there is
 * no link from it to a family — failing to make that link is the whole content of the row. The
 * inventory says the same in its own words. Clearing those is an admin's job, from the screen that
 * lists them.
 */
@Injectable()
export class ErasureService {
    private readonly logger = new Logger('Erasure');

    constructor(
        @InjectRepository(Profile) private readonly profiles: Repository<Profile>,
        @InjectDataSource() private readonly dataSource: DataSource,
        private readonly audit: AuditService,
        private readonly storage: S3Service,
        private readonly enrollments: EnrollmentService,
        private readonly consents: PublicationConsentService,
    ) {}

    /**
     * The family asks — from the portal, or through the office, which writes down a request made by
     * phone, email or at the desk (`via`). Nothing is deleted here: the office has to look first.
     */
    async request(profileId: number, actor: Actor, via?: ErasureRequestChannel): Promise<{ requestedAt: Date }> {
        const profile = await this.profiles.findOne({ where: { id: profileId } });
        if (!profile) throw new NotFoundException('Profile not found');
        if (isErased(profile)) throw new ConflictException({ message: 'Contul e deja șters.', error: 'ALREADY_ERASED' });

        // A second request before the first is served is the same request made twice, so the first
        // day stands: it is the one the thirty-day term runs from.
        const requestedAt = profile.erasureRequestedAt ?? new Date();
        // The column and the trail together, as in `erase` below: a request on file that nothing
        // accounts for is the same gap one step earlier.
        await this.dataSource.transaction(async (manager) => {
            const written = await manager.update(Profile, { id: profileId, erasedAt: IsNull() }, { erasureRequestedAt: requestedAt });
            if (!written.affected) throw new ConflictException({ message: 'Contul e deja șters.', error: 'ALREADY_ERASED' });
            await this.audit.record(
                {
                    actor,
                    action: AuditAction.UPDATED,
                    entityType: 'Profile',
                    entityId: profileId,
                    changes: { erasureRequestedAt: { from: null, to: requestedAt.toISOString() } },
                    note: via ? `cerere de ștergere, primită de birou (${CHANNEL_NOTES[via]})` : 'cerere de ștergere',
                },
                manager,
            );
        });

        return { requestedAt };
    }

    /**
     * The family changes its mind — from the portal, or by telling the office (`byOffice`). The
     * request goes; nothing else moves.
     */
    async withdrawRequest(profileId: number, actor: Actor, byOffice = false): Promise<void> {
        const profile = await this.profiles.findOne({ where: { id: profileId } });
        if (!profile) throw new NotFoundException('Profile not found');
        if (isErased(profile)) throw new ConflictException({ message: 'Contul e deja șters.', error: 'ALREADY_ERASED' });
        if (!profile.erasureRequestedAt) return;

        // Read out here: inside the closure TypeScript can no longer see that the guard above ruled
        // out null.
        const requestedAt = profile.erasureRequestedAt;
        await this.dataSource.transaction(async (manager) => {
            // Only while the family is still there: the erasure takes this row's lock, so a
            // withdrawal that waited for it finds the family already gone and must not write a
            // "request withdrawn" line after the "erased" one.
            const written = await manager.update(Profile, { id: profileId, erasedAt: IsNull() }, { erasureRequestedAt: null });
            if (!written.affected) throw new ConflictException({ message: 'Contul e deja șters.', error: 'ALREADY_ERASED' });
            await this.audit.record(
                {
                    actor,
                    action: AuditAction.UPDATED,
                    entityType: 'Profile',
                    entityId: profileId,
                    changes: { erasureRequestedAt: { from: requestedAt.toISOString(), to: null } },
                    note: byOffice ? 'cerere de ștergere retrasă, prin birou' : 'cerere de ștergere retrasă',
                },
                manager,
            );
        });
    }

    /** Families waiting, oldest request first — the office's queue, and the thirty-day clock. */
    async pending(): Promise<Profile[]> {
        return this.profiles.find({
            where: { erasureRequestedAt: Not(IsNull()), erasedAt: IsNull() },
            order: { erasureRequestedAt: 'ASC' },
        });
    }

    /**
     * Carries it out. One transaction: a half-erased family is worse than an un-erased one.
     *
     * The audit entry is written inside it, like every other, and it is the one record that outlives
     * the family — by design, and safely, because the trail stores identifiers rather than names
     * (E07 S3). "Who erased profile 412 and when" has to remain answerable precisely *because*
     * everything else is gone.
     */
    async erase(profileId: number, actor: Actor, reason: ErasureReason = 'request'): Promise<ErasureReport> {
        const profile = await this.profiles.findOne({ where: { id: profileId }, relations: { user: true } });
        if (!profile) throw new NotFoundException('Profile not found');
        if (isErased(profile)) throw new ConflictException({ message: 'Contul e deja șters.', error: 'ALREADY_ERASED' });

        // Not while an invoice of theirs is still on its way to SmartBill: its fiscal document is
        // written from the name this erasure is about to empty. See `FISCAL_WORK_OUTSTANDING`.
        const inFlight = await this.dataSource
            .getRepository(Invoice)
            .count({ where: { parent: { id: profileId }, fiscalStatus: In([...FISCAL_WORK_OUTSTANDING]) } });
        if (inFlight > 0) {
            throw new ConflictException({
                message: `Family ${profileId} has ${inFlight} invoice(s) still on their way to SmartBill; it is erased once they are issued or withdrawn.`,
                error: 'FAMILY_HAS_FISCAL_WORK',
            });
        }

        /** Filled inside the transaction, acted on after it commits. */
        let objectKeys: string[] = [];

        const report = await this.dataSource.transaction(async (manager) => {
            const children = await manager.find(Child, { where: { parent: { id: profileId } }, select: { id: true } });
            const childIds = children.map((child) => child.id);

            // Read before the rows go. Object keys are derived from identifiers (`project.keys.ts`),
            // so once the rows are deleted there is no way left to work out what to remove from the
            // bucket — the objects would sit there for good.
            objectKeys = childIds.length ? await this.projectObjectKeys(manager, childIds) : [];

            // Before the children go: `Lead.child` is SET NULL, and the row keeps its own copies of
            // the child's name and birth date, written from a public form.
            //
            // Matched by address as well as by the link, because a lead an admin typed in from a
            // phone call has neither — see `leadsOfFamily`. Two steps rather than one `delete`:
            // TypeORM reads an array criterion as a list of ids, so the OR has to be a `find`.
            const leadRows = await manager.find(Lead, { where: leadsOfFamily(profile), select: { id: true } });
            const leadIds = leadRows.map((lead) => lead.id);
            if (leadIds.length) await manager.delete(Lead, leadIds);

            // One delete, and the cascades take enrolments, attendance, announced absences, waitlist
            // entries, session-count overrides and projects with them. The seats those children held
            // — enrolled, on trial, offered from a list — are taken first and handed on after: the
            // cascade frees them without telling anybody waiting.
            // Before the children too: their publication consents go with them, and a consent still
            // in force may be work on the school's page that somebody now has to take down.
            await this.consents.announceErasure(childIds, manager);

            const seatsHeldIn = await this.enrollments.lockSeatsHeldBy(childIds, manager);

            // The reason is re-read here, under the family row's lock, because what pressed the
            // button read the family a while ago. A request withdrawn since — the parent pressing
            // „Renunț la cerere" while the office's queue was open — has to stop the erasure, not be
            // overtaken by it: the QA of 26 September 2026 erased a family three seconds after its
            // withdrawal, and the trail said both. The withdrawal writes this row, so the two
            // cannot interleave; and the lock comes after the groups', the order `enrol` takes them
            // in, since `enrol` is also what cancels a withdrawal.
            const current = await manager.findOne(Profile, { where: { id: profileId }, lock: { mode: 'pessimistic_write' } });
            if (!current || isErased(current)) throw new ConflictException({ message: 'Contul e deja șters.', error: 'ALREADY_ERASED' });
            assertStillDue(current, reason);
            // The account as it is now, under the lock: read before it, an approval that attached a
            // claimant meanwhile left that account standing on the emptied row, with its sessions
            // and its acceptances (review of 27 September 2026).
            const [attached] = await manager.query<{ user_id: number | null }[]>('SELECT user_id FROM profiles WHERE id = $1', [profileId]);
            const accountId = attached?.user_id ?? null;

            if (childIds.length) await manager.delete(Child, childIds);
            await this.enrollments.offerFreeSeatsIn(seatsHeldIn, manager);

            await manager.delete(FamilyMonthAmount, { parent: { id: profileId } });
            const discounts = await manager.delete(Discount, { parent: { id: profileId } });

            // A document sent to this family and then moved to another family's child (E14 S7) is no
            // longer theirs, so the cascade above does not reach it — but its `sentToEmail` is still
            // this family's address. The inventory says the erasure has to find it; by the vouched
            // address, like the queue below (review of 25 September 2026).
            const { email: vouchedEmail } = vouchedAddresses(profile);
            if (vouchedEmail) {
                await manager
                    .createQueryBuilder()
                    .update(Project)
                    .set({ sentToEmail: null })
                    .where('lower("sentToEmail") = lower(:email)', { email: vouchedEmail })
                    .execute();
            }

            // The messages written to the family: by the link, and by address for the rows without
            // one — only a vouched address (`vouchedAddresses`), or the office's address typed into a
            // profile would take the office's copy of every notice down with the family. The link
            // never names the office's own notices about the family, so those stay.
            const messages = await manager.delete(OutboxMessage, messagesOfFamily(profile));

            const invoices = await manager.find(Invoice, { where: { parent: { id: profileId } }, select: { id: true } });
            const invoiceIds = invoices.map((invoice) => invoice.id);
            // The figures stay — they are the accounting record — but the sentence an admin wrote
            // about the family on the same row does not.
            if (invoiceIds.length) await manager.update(Payment, { invoice: { id: In(invoiceIds) } }, { notes: null });
            // Two steps: an `UPDATE` cannot join, and the line reaches the family through the
            // payment and then the invoice.
            const payments = invoiceIds.length ? await manager.find(Payment, { where: { invoice: { id: In(invoiceIds) } }, select: { id: true } }) : [];
            const accounts = await accountsOnlyOfFamily(manager, profileId);
            if (payments.length) {
                await manager.update(BankStatementLine, [{ payment: { id: In(payments.map((payment) => payment.id)) } }, { payerIban: In(accounts) }], {
                    counterparty: null,
                    payerIban: null,
                    description: ERASED_STATEMENT_TEXT,
                });
            }

            // An account created from one of those links and still waiting for the office to attach
            // it is the family's account too, only not attached yet: it goes with the family, like
            // the attached one below (review of 26 September 2026). Read before the links it hangs
            // off are deleted.
            const waiting = await manager
                .getRepository(AccountClaim)
                .createQueryBuilder('claim')
                .innerJoin('claim.user', 'claimant')
                .select('claimant.id', 'userId')
                .andWhere('claim.profile_id = :profileId', { profileId })
                .andWhere('NOT EXISTS (SELECT 1 FROM profiles attached WHERE attached.user_id = claimant.id)')
                .getRawMany<{ userId: number }>();
            if (waiting.length)
                await manager.delete(
                    User,
                    waiting.map((row) => row.userId),
                );

            // The links to create an account on this family hang off the profile, not the account,
            // and the profile stays — emptied — so nothing cascades to them: each one kept the
            // family's address until 30 days after it expired (review of 26 September 2026).
            await manager.delete(AccountClaim, { profile: { id: profileId } });

            // Cascades to sessions, e-mail confirmations and document acceptances, and sets
            // `Profile.user` to null on the way out.
            if (accountId) await manager.delete(User, accountId);

            const now = new Date();
            await manager.update(Profile, profileId, erasedProfileFields(now));

            await this.audit.record(
                {
                    actor,
                    action: AuditAction.UPDATED,
                    entityType: 'Profile',
                    entityId: profileId,
                    changes: {
                        erasedAt: { from: null, to: now.toISOString() },
                        childrenRemoved: { from: null, to: childIds.length },
                        invoicesKept: { from: null, to: invoiceIds.length },
                    },
                    note: ERASURE_NOTES[reason],
                },
                manager,
            );

            return {
                profileId,
                childrenRemoved: childIds.length,
                leadsRemoved: leadIds.length,
                discountsRemoved: discounts.affected ?? 0,
                messagesRemoved: messages.affected ?? 0,
                invoicesKept: invoiceIds.length,
                accountRemoved: Boolean(accountId),
                filesRemoved: 0,
            };
        });

        // **After the commit, and never inside it.** Object storage has no rollback: deleting a
        // child's work and then having the transaction fail would destroy files belonging to a
        // family still on file. A failure in the other direction is recoverable — an object nobody
        // can reach any more, which the same keys can clear later — so it is logged and the erasure
        // still counts as done.
        report.filesRemoved = await this.removeObjects(objectKeys);

        // No names, on purpose: this line ends up in a log file, and a log is not a place a family's
        // name should survive its own erasure.
        this.logger.log(
            `Erased profile ${profileId}: ${report.childrenRemoved} child(ren), ${report.leadsRemoved} lead(s), ` +
                `${report.discountsRemoved} discount(s), ${report.messagesRemoved} message(s); ${report.invoicesKept} invoice(s) kept.`,
        );

        return report;
    }

    /**
     * Every object the children's projects put in the bucket: each stored file, and the thumbnail
     * where one was generated.
     *
     * Invoice PDFs are deliberately not here. They are the other half of what the accounting
     * obligation keeps, and they belong to the invoices that survive.
     */
    private async projectObjectKeys(manager: EntityManager, childIds: number[]): Promise<string[]> {
        const projects = await manager.find(Project, {
            where: { child: { id: In(childIds) } },
            relations: { versions: { files: true } },
        });

        return projects.flatMap((project) => [
            // Whatever `hasThumbnail` says: the job can write the picture after the row was read.
            projectThumbnailKey(project.id),
            ...(project.versions ?? []).flatMap((version) => (version.files ?? []).map((file) => projectFileKey(project.id, version.id, file.id))),
        ]);
    }

    /** Deletes what it can and says how many; one unreachable object does not undo an erasure. */
    private async removeObjects(keys: string[]): Promise<number> {
        let removed = 0;
        for (const key of keys) {
            try {
                await this.storage.deleteObject(key);
                removed += 1;
            } catch (error: unknown) {
                // The key, not the child: this line ends up in a log, and the keys carry
                // identifiers only, which is why `project.keys.ts` derives them that way.
                this.logger.error(`Could not remove ${key} after an erasure: ${error instanceof Error ? error.message : String(error)}`);
            }
        }
        return removed;
    }
}

/**
 * Whether the reason an erasure was started for still holds. A family erased "at its request" has a
 * request on file; one erased at the end of its withdrawal term is still withdrawn — `enrol` cancels
 * a withdrawal, so a family that came back is not one the calendar may empty. An enquiry that ran
 * its term has nothing a family can take back.
 */
export function assertStillDue(profile: Pick<Profile, 'id' | 'erasureRequestedAt' | 'withdrawnAt'>, reason: ErasureReason): void {
    if (reason === 'request' && !profile.erasureRequestedAt) {
        throw new ConflictException({
            message: `Family ${profile.id} has no erasure request on file — withdrawn, or never made — so nothing was erased.`,
            error: 'NO_ERASURE_REQUEST',
        });
    }
    if (reason === 'withdrawal_term' && !profile.withdrawnAt) {
        throw new ConflictException({
            message: `Family ${profile.id} is no longer withdrawn, so nothing was erased at term.`,
            error: 'FAMILY_NOT_WITHDRAWN',
        });
    }
}
