import { familyContact } from 'src/modules/mail/family-contact';
import { Injectable, NotFoundException } from '@nestjs/common';
import { InjectDataSource, InjectRepository } from '@nestjs/typeorm';
import { DataSource, EntityManager, In, IsNull, Repository } from 'typeorm';
import { Child } from 'src/entities/child.entity';
import { Profile } from 'src/entities/profile.entity';
import { PublicationConsent } from 'src/entities/publication-consent.entity';
import { AuditAction } from 'src/enum/audit-action.enum';
import { ConsentChannel } from 'src/enum/consent-channel.enum';
import { PublicationPurpose } from 'src/enum/publication-purpose.enum';
import { AuditService, type Actor } from 'src/modules/audit/audit.service';
import { OutboxService } from 'src/modules/mail/outbox.service';
import { MailTemplateService } from 'src/modules/mail/mail-template.service';
import { officeAddress } from 'src/modules/mail/office-address';
import { adminFamilyUrl, contactUrl } from 'src/modules/auth/portal-urls';
import { romanianDay } from 'src/modules/invoice/money-words';
import { schoolDay } from 'src/common/school-clock';
import { toIsoDate } from 'src/modules/class-session/class-session.dates';
import { PUBLICATION_CONSENT_VERSIONS } from './publication-consent.texts';

/** Who wrote the change down, in the words of the confirmation: the one chance for a family to notice the wrong child. */
const RECORDED_BY = 'de birou, la cererea ta';
import { consentsByPurpose } from './publication-consent.rules';

/**
 * The answers, as the service builds them. `contract.ts` checks each against `@itbridge/types`, the
 * way it checks every computed shape: the enums here are the entity's, the contract's are literals.
 */
export interface PublicationConsentRecord {
    id: number;
    purpose: PublicationPurpose;
    textVersion: string;
    grantedAt: string;
    grantedVia: ConsentChannel;
    revokedAt: string | null;
    revokedVia: ConsentChannel | null;
}

export interface ChildConsents {
    childId: number;
    firstName: string;
    lastName: string;
    purposes: {
        purpose: PublicationPurpose;
        currentVersion: string;
        inForce: PublicationConsentRecord | null;
        history: PublicationConsentRecord[];
    }[];
}

export interface FamilyConsents {
    profileId: number;
    children: ChildConsents[];
}

export interface ConsentInForce {
    consentId: number;
    purpose: PublicationPurpose;
    textVersion: string;
    grantedAt: string;
    grantedVia: ConsentChannel;
    child: { id: number; firstName: string; lastName: string; birthDate: string };
    family: { id: number; firstName: string; lastName: string };
    group: { id: number; name: string } | null;
}

/** A child with its family and the family's account — enough to check ownership and to write to them. */
type ChildWithFamily = Child & { parent: Profile };

/** "25 septembrie 2026", on the school's calendar. */
function dayInWords(at: Date): string {
    const day = schoolDay(at);
    return `${romanianDay(day)} ${day.slice(0, 4)}`;
}

function toRecord(row: PublicationConsent): PublicationConsentRecord {
    return {
        id: row.id,
        purpose: row.purpose,
        textVersion: row.textVersion,
        grantedAt: row.grantedAt.toISOString(),
        grantedVia: row.grantedVia,
        revokedAt: row.revokedAt ? row.revokedAt.toISOString() : null,
        revokedVia: row.revokedVia,
    };
}

/**
 * A family's consent to use a child's work — E07 S2.
 *
 * **The rows are the answer.** Whether a child's work may be used today is whether a row for that
 * child and purpose has no `revokedAt`; nothing else in the platform keeps a second copy of it. The
 * epic asked for that in so many words — a snapshot anywhere else is for display speed, never a
 * place that can answer differently.
 *
 * **The office writes it down**, from a signed paper form or a phone call; the audit trail says who, and
 * the family is told either way. `portal` stays in `ConsentChannel` for the rows families wrote while they
 * had accounts.
 *
 * **Withdrawing is the half that has to reach a person.** The platform publishes nothing: the public
 * site does not read from it, and the school's social pages are outside it. So "the work comes down"
 * cannot be a query that stops returning a row — it is somebody taking a post down. The office
 * records every withdrawal itself, and the screen it presses says what to take down.
 */
@Injectable()
export class PublicationConsentService {
    constructor(
        @InjectRepository(Child) private readonly children: Repository<Child>,
        @InjectRepository(PublicationConsent) private readonly consents: Repository<PublicationConsent>,
        @InjectDataSource() private readonly dataSource: DataSource,
        private readonly audit: AuditService,
        private readonly outbox: OutboxService,
        private readonly mailTemplates: MailTemplateService,
    ) {}

    /** Every child of one family, every purpose, with the history. The caller decides whose family. */
    async forProfile(profileId: number): Promise<FamilyConsents> {
        const children = await this.children.find({ where: { parent: { id: profileId } }, order: { id: 'ASC' } });
        const rows = children.length
            ? await this.consents.find({ where: { child: { id: In(children.map((child) => child.id)) } }, relations: { child: true } })
            : [];

        return {
            profileId,
            children: children.map((child) =>
                this.stateOf(
                    child,
                    rows.filter((row) => row.child.id === child.id),
                ),
            ),
        };
    }

    /**
     * The children whose work may be used for `purpose` today — the office's list, read before a
     * work goes on the site or on a social page.
     *
     * This is the check the epic puts "at the moment of display": the site is static and the posts
     * are made by hand, so the moment of display is the moment somebody picks the work, and this is
     * what they pick from.
     */
    async inForce(purpose: PublicationPurpose): Promise<ConsentInForce[]> {
        const rows = await this.consents.find({
            where: { purpose, revokedAt: IsNull() },
            relations: { child: { parent: true, group: true } },
        });

        return rows
            .map((row) => ({
                consentId: row.id,
                purpose: row.purpose,
                textVersion: row.textVersion,
                grantedAt: row.grantedAt.toISOString(),
                grantedVia: row.grantedVia,
                child: {
                    id: row.child.id,
                    firstName: row.child.firstName,
                    lastName: row.child.lastName,
                    // TypeORM hands a `date` column back as `YYYY-MM-DD` text although the entity says
                    // `Date`; `toIsoDate` takes either, so the answer does not hang on which one arrives.
                    birthDate: toIsoDate(row.child.birthDate),
                },
                family: { id: row.child.parent.id, firstName: row.child.parent.firstName, lastName: row.child.parent.lastName },
                group: row.child.group ? { id: row.child.group.id, name: row.child.group.name } : null,
            }))
            .sort(
                (a, b) =>
                    a.child.lastName.localeCompare(b.child.lastName, 'ro') ||
                    a.child.firstName.localeCompare(b.child.firstName, 'ro') ||
                    a.child.id - b.child.id,
            );
    }

    /**
     * Records a consent. A second one while the first is in force is the same fact twice, so it
     * changes nothing — not even the day, the way a second acceptance of the terms does not move
     * the first.
     */
    async grant(childId: number, purpose: PublicationPurpose, actor: Actor): Promise<ChildConsents> {
        const child = await this.childFor(childId);
        const via = ConsentChannel.OFFICE;

        return this.dataSource.transaction(async (manager) => {
            const inserted = await manager
                .createQueryBuilder()
                .insert()
                .into(PublicationConsent)
                .values({ child: { id: child.id }, purpose, textVersion: PUBLICATION_CONSENT_VERSIONS[purpose], grantedVia: via })
                // The partial unique index is the rule; a conflict is the consent already in force,
                // which is the effect this request asked for.
                .orIgnore()
                .returning(['id', 'grantedAt', 'textVersion'])
                .execute();
            const written = (inserted.raw as { id: number; grantedAt: Date; textVersion: string }[])[0];

            if (written) {
                await this.audit.recordPersonalDataChange(
                    {
                        actor,
                        action: AuditAction.CREATED,
                        entityType: 'PublicationConsent',
                        entityId: written.id,
                        fields: ['purpose', 'textVersion', 'grantedAt', 'grantedVia'],
                        note: `acord pentru lucrările copilului #${child.id}, consemnat de birou`,
                    },
                    manager,
                );
                const mail = await this.mailTemplates.render('publication-consent-granted', {
                    firstName: familyContact(child.parent).firstName,
                    childFirstName: child.firstName,
                    grantedOn: dayInWords(new Date(written.grantedAt)),
                    recordedBy: RECORDED_BY,
                    contactUrl: contactUrl(),
                });
                await this.outbox.queueOrRecord(
                    { email: familyContact(child.parent).email },
                    {
                        subject: mail.subject,
                        bodyText: mail.bodyText,
                        bodyHtml: mail.bodyHtml ?? undefined,
                        dedupeKey: `publication-consent-granted:${written.id}`,
                        profileId: child.parent.id,
                    },
                    manager,
                );
            }

            return this.stateOf(child, await manager.getRepository(PublicationConsent).find({ where: { child: { id: child.id } } }));
        });
    }

    /**
     * Withdraws the consent in force, if there is one. With nothing in force there is nothing to
     * withdraw and nobody to tell, so the answer is the state as it stands.
     */
    async revoke(childId: number, purpose: PublicationPurpose, actor: Actor): Promise<ChildConsents> {
        const child = await this.childFor(childId);
        const via = ConsentChannel.OFFICE;

        return this.dataSource.transaction(async (manager) => {
            const updated = await manager
                .createQueryBuilder()
                .update(PublicationConsent)
                .set({ revokedAt: () => 'now()', revokedVia: via })
                .where('child_id = :childId', { childId: child.id })
                .andWhere('purpose = :purpose', { purpose })
                .andWhere('"revokedAt" IS NULL')
                .returning(['id', 'grantedAt', 'revokedAt'])
                .execute();
            const revoked = (updated.raw as { id: number; grantedAt: Date; revokedAt: Date }[])[0];

            if (revoked) {
                await this.audit.recordPersonalDataChange(
                    {
                        actor,
                        action: AuditAction.UPDATED,
                        entityType: 'PublicationConsent',
                        entityId: revoked.id,
                        fields: ['revokedAt', 'revokedVia'],
                        note: `acord retras pentru lucrările copilului #${child.id}, consemnat de birou`,
                    },
                    manager,
                );
                await this.tellFamilyItWasWithdrawn(child, revoked, manager);
            }

            return this.stateOf(child, await manager.getRepository(PublicationConsent).find({ where: { child: { id: child.id } } }));
        });
    }

    private async tellFamilyItWasWithdrawn(child: ChildWithFamily, revoked: { id: number; revokedAt: Date }, manager: EntityManager): Promise<void> {
        const mail = await this.mailTemplates.render('publication-consent-revoked', {
            firstName: familyContact(child.parent).firstName,
            childFirstName: child.firstName,
            revokedOn: dayInWords(new Date(revoked.revokedAt)),
            recordedBy: RECORDED_BY,
            contactUrl: contactUrl(),
        });
        await this.outbox.queueOrRecord(
            { email: familyContact(child.parent).email },
            {
                subject: mail.subject,
                bodyText: mail.bodyText,
                bodyHtml: mail.bodyHtml ?? undefined,
                dedupeKey: `publication-consent-revoked:${revoked.id}`,
                profileId: child.parent.id,
            },
            manager,
        );
    }

    /**
     * The takedown notice for consents an erasure is about to remove — the review of 25 September 2026.
     *
     * The rows go with the children (`CASCADE`), and the erasure told nobody: a child's work could
     * stay on the school's page as "Maria P., 9 ani" with the one record that it was ever agreed to
     * gone, and `/admin/acorduri` simply stopped listing her. The platform publishes nothing — the
     * site is static and social media are outside it — so what a withdrawal does, the erasure has to
     * do too: tell the office, in the same transaction, that it may have something to take down.
     * Called before the children are deleted, with the erasure's manager. GDPR art. 17(2) asks as
     * much of data that was made public.
     *
     * A single child removed from the family's page or from Profil (`ChildService.deleteChild`) takes
     * its consent the same way, and says so in `recordedBy`.
     */
    async announceErasure(childIds: number[], manager: EntityManager, recordedBy = 'odată cu ștergerea datelor familiei'): Promise<number> {
        if (childIds.length === 0) return 0;
        const inForce = await manager.getRepository(PublicationConsent).find({
            where: { child: { id: In(childIds) }, revokedAt: IsNull() },
            relations: { child: { parent: true } },
        });

        const erasedOn = dayInWords(new Date());
        for (const consent of inForce) {
            const child = consent.child;
            const mail = await this.mailTemplates.render('publication-consent-revoked-office', {
                childName: `${child.firstName} ${child.lastName}`.trim(),
                familyName: `${child.parent.firstName} ${child.parent.lastName}`.trim(),
                grantedOn: dayInWords(new Date(consent.grantedAt)),
                revokedOn: erasedOn,
                recordedBy,
                familyUrl: adminFamilyUrl(child.parent.id),
            });
            await this.outbox.queue(
                {
                    to: officeAddress(),
                    subject: mail.subject,
                    bodyText: mail.bodyText,
                    bodyHtml: mail.bodyHtml ?? undefined,
                    dedupeKey: `publication-consent-erased-office:${consent.id}`,
                },
                manager,
            );
        }
        return inForce.length;
    }

    private async childFor(childId: number): Promise<ChildWithFamily> {
        const child = await this.children.findOne({ where: { id: childId }, relations: { parent: true } });
        if (!child || !child.parent) throw new NotFoundException('Child not found');
        return child;
    }

    private stateOf(child: Pick<Child, 'id' | 'firstName' | 'lastName'>, rows: PublicationConsent[]): ChildConsents {
        return {
            childId: child.id,
            firstName: child.firstName,
            lastName: child.lastName,
            purposes: consentsByPurpose(rows).map((state) => ({
                purpose: state.purpose,
                currentVersion: PUBLICATION_CONSENT_VERSIONS[state.purpose],
                inForce: state.inForce ? toRecord(state.inForce) : null,
                history: state.history.map(toRecord),
            })),
        };
    }
}
