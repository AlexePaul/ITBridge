import { Injectable, NotFoundException } from '@nestjs/common';
import { InjectRepository } from '@nestjs/typeorm';
import { In, Repository } from 'typeorm';
import { Profile } from 'src/entities/profile.entity';
import { Child } from 'src/entities/child.entity';
import { Invoice } from 'src/entities/invoice.entity';
import { Payment } from 'src/entities/payment.entity';
import { Discount } from 'src/entities/discount.entity';
import { Enrollment } from 'src/entities/enrollment.entity';
import { WaitlistEntry } from 'src/entities/waitlist-entry.entity';
import { Attendance } from 'src/entities/attendance.entity';
import { AbsenceNotice } from 'src/entities/absence-notice.entity';
import { FamilyMonthAmount } from 'src/entities/family-month-amount.entity';
import { SessionCountOverride } from 'src/entities/session-count-override.entity';
import { Project } from 'src/entities/project.entity';
import { Lead } from 'src/entities/lead.entity';
import { accountsOnlyOfFamily, leadsOfFamily, messagesOfFamily } from './family-rows';
import { sameAddress } from 'src/common/same-address';
import { ProjectStatus } from 'src/enum/project-status.enum';
import { OutboxMessage } from 'src/entities/outbox-message.entity';
import { BankStatementLine } from 'src/entities/bank-statement-line.entity';
import { PublicationConsent } from 'src/entities/publication-consent.entity';
import type { ExportedPayment, ExportedStatementLine, FamilyExport } from './export.types';
import { exportLabel } from './export-labels';

/**
 * Everything the school holds about one family, in one document — E07 S4, the access right.
 *
 * The map is `linkedVia` in the data inventory (E07 S1): for every table that holds personal data
 * about a family, it names the path from the row back to the `Profile`. The queries below are that
 * map, written out. They are written out rather than generated because the shape of the answer
 * matters — a family opening this should recognise their own life in it, not read a dump of
 * normalised tables — and `export.spec.ts` closes the gap the hand-writing opens: it fails if the
 * inventory names a table this service does not read.
 *
 * Deliberately absent: **Nothing about other families.** A class session tells you when the group met; it is the
 *   school's timetable, and it is included. Who else sat in the room is not.
 */
@Injectable()
export class ExportService {
    constructor(
        @InjectRepository(Profile) private readonly profiles: Repository<Profile>,
        @InjectRepository(Child) private readonly children: Repository<Child>,
        @InjectRepository(Invoice) private readonly invoices: Repository<Invoice>,
        @InjectRepository(Payment) private readonly payments: Repository<Payment>,
        @InjectRepository(Discount) private readonly discounts: Repository<Discount>,
        @InjectRepository(Enrollment) private readonly enrollments: Repository<Enrollment>,
        @InjectRepository(WaitlistEntry) private readonly waitlist: Repository<WaitlistEntry>,
        @InjectRepository(Attendance) private readonly attendances: Repository<Attendance>,
        @InjectRepository(AbsenceNotice) private readonly absences: Repository<AbsenceNotice>,
        @InjectRepository(FamilyMonthAmount) private readonly customAmounts: Repository<FamilyMonthAmount>,
        @InjectRepository(SessionCountOverride) private readonly overrides: Repository<SessionCountOverride>,
        @InjectRepository(Project) private readonly projects: Repository<Project>,
        @InjectRepository(Lead) private readonly leads: Repository<Lead>,
        @InjectRepository(OutboxMessage) private readonly outbox: Repository<OutboxMessage>,
        @InjectRepository(BankStatementLine) private readonly statementLines: Repository<BankStatementLine>,
        @InjectRepository(PublicationConsent) private readonly consents: Repository<PublicationConsent>,
    ) {}

    /** Which tables this service reads. `export.spec.ts` compares it with the inventory. */
    static readonly COVERS = [
        'Profile',
        'Child',
        'Enrollment',
        'WaitlistEntry',
        'Attendance',
        'AbsenceNotice',
        'SessionCountOverride',
        'Invoice',
        'Payment',
        'BankStatementLine',
        'Discount',
        'FamilyMonthAmount',
        'Project',
        'ProjectVersion',
        'ProjectFile',
        'ProjectLink',
        'Lead',
        'OutboxMessage',
        'PublicationConsent',
    ] as const;

    async forProfile(profileId: number): Promise<FamilyExport> {
        const profile = await this.profiles.findOne({ where: { id: profileId } });
        if (!profile) throw new NotFoundException('Profile not found');

        const children = await this.children.find({
            where: { parent: { id: profileId } },
            relations: { group: { room: { location: true } } },
            order: { id: 'ASC' },
        });
        const childIds = children.map((child) => child.id);

        // Every child list below goes through `ofChildren`, which short-circuits an empty id set.
        // `In([])` is not an error and not a match either, so the six queries would run and return
        // nothing; the guard says out loud that a family with no children exports as empty rather
        // than arriving there by accident.
        const ofChildren = async <T>(run: () => Promise<T[]>): Promise<T[]> => (childIds.length ? run() : []);

        const [enrollments, waitlist, attendances, absences, overrides, projects, consents] = await Promise.all([
            ofChildren(() => this.enrollments.find({ where: { child: { id: In(childIds) } }, relations: { child: true, group: true }, order: { id: 'ASC' } })),
            ofChildren(() => this.waitlist.find({ where: { child: { id: In(childIds) } }, relations: { child: true, group: true }, order: { id: 'ASC' } })),
            ofChildren(() =>
                this.attendances.find({
                    where: { child: { id: In(childIds) } },
                    relations: { child: true, classSession: { group: true } },
                    order: { id: 'ASC' },
                }),
            ),
            ofChildren(() =>
                this.absences.find({
                    where: { child: { id: In(childIds) } },
                    relations: { child: true, classSession: true, replacementSession: { group: true } },
                    order: { id: 'ASC' },
                }),
            ),
            ofChildren(() => this.overrides.find({ where: { child: { id: In(childIds) } }, relations: { child: true }, order: { id: 'ASC' } })),
            ofChildren(() =>
                this.projects.find({
                    where: { child: { id: In(childIds) } },
                    relations: { child: true, versions: { files: true }, links: true },
                    order: { id: 'ASC' },
                }),
            ),
            ofChildren(() => this.consents.find({ where: { child: { id: In(childIds) } }, relations: { child: true }, order: { id: 'ASC' } })),
        ]);

        const invoices = await this.invoices.find({ where: { parent: { id: profileId } }, order: { id: 'ASC' } });
        const customAmounts = await this.customAmounts.find({ where: { parent: { id: profileId } }, order: { monthIssued: 'ASC' } });
        const invoiceIds = invoices.map((invoice) => invoice.id);
        const payments = invoiceIds.length
            ? await this.payments.find({ where: { invoice: { id: In(invoiceIds) } }, relations: { invoice: true }, order: { id: 'ASC' } })
            : [];
        // E16/S8: a line of the school's bank statement reaches a family only through the payment it
        // became — the inventory's `linkedVia` — or through an account that pays only for this family.
        const paymentIds = payments.map((payment) => payment.id);
        const accounts = await accountsOnlyOfFamily(this.statementLines.manager, profileId);
        const statementLines = paymentIds.length
            ? await this.statementLines.find({
                  where: [{ payment: { id: In(paymentIds) } }, { payerIban: In(accounts) }],
                  relations: { payment: true },
                  order: { id: 'ASC' },
              })
            : [];
        const discounts = await this.discounts.find({ where: { parent: { id: profileId } }, order: { id: 'ASC' } });
        // Not `{ profile: { id } }` alone: a lead an admin typed in from a phone call has no link
        // to either the family or the child, so the family's first contact with the school would be
        // missing from the copy of "everything we hold about you". See `leadsOfFamily`.
        const leads = await this.leads.find({ where: leadsOfFamily(profile), order: { id: 'ASC' } });

        // The messages written to the family — by the link where the queue has one, and by the
        // address for the rows it does not (`messagesOfFamily`).
        const messages = await this.outbox.find({ where: messagesOfFamily(profile), order: { id: 'ASC' } });

        return {
            generatedAt: new Date().toISOString(),
            parinte: {
                nume: `${profile.firstName} ${profile.lastName}`.trim(),
                email: profile.email ?? null,
                telefon: profile.phone ?? null,
                adresa: profile.address ?? null,
                contactDeUrgenta: profile.emergencyContactName
                    ? {
                          nume: profile.emergencyContactName,
                          relatie: profile.emergencyContactRelation ?? null,
                          telefon: profile.emergencyContactPhone ?? null,
                      }
                    : null,
                relatie: profile.relation ?? null,
                celalaltParinte:
                    profile.secondFirstName || profile.secondLastName || profile.secondPhone || profile.secondEmail
                        ? {
                              prenume: profile.secondFirstName ?? null,
                              nume: profile.secondLastName ?? null,
                              telefon: profile.secondPhone ?? null,
                              email: profile.secondEmail ?? null,
                              relatie: profile.secondRelation ?? null,
                              primesteMesajele: profile.messagesToSecond,
                          }
                        : null,
                clientSmartBill: profile.smartBillClient
                    ? {
                          nume: profile.smartBillClient.name,
                          adresa: profile.smartBillClient.address,
                          localitate: profile.smartBillClient.city,
                          judet: profile.smartBillClient.county,
                      }
                    : null,
                acceptaComunicariComerciale: profile.marketingOptIn,
                // E04/S5: the day the school recorded that the family left, from which its data's
                // term runs (E22/S3) — a fact about the family the family is entitled to see.
                retrasaLa: profile.withdrawnAt ? String(profile.withdrawnAt).slice(0, 10) : null,
            },
            copii: children.map((child) => ({
                nume: `${child.firstName} ${child.lastName}`.trim(),
                dataNasterii: toDay(child.birthDate),
                inregistratLa: child.createdAt?.toISOString() ?? null,
                grupa: child.group ? child.group.name : null,
                locatie: child.group?.room?.location?.name ?? null,
                inscrieri: enrollments
                    .filter((row) => row.child?.id === child.id)
                    .map((row) => ({
                        grupa: row.group?.name ?? null,
                        stare: exportLabel('enrollment', row.status),
                        de: toDay(row.startDate),
                        pana: toDay(row.endDate),
                        motivIesire: row.exitReason ?? null,
                        contractSemnatLa: toDay(row.contractSignedAt),
                    })),
                listaDeAsteptare: waitlist
                    .filter((row) => row.child?.id === child.id)
                    .map((row) => ({
                        grupa: row.group?.name ?? null,
                        stare: exportLabel('waitlist', row.status),
                        cerutLa: row.createdAt?.toISOString() ?? null,
                        oferitLa: row.offeredAt?.toISOString() ?? null,
                        raspunsPanaLa: row.respondBy?.toISOString() ?? null,
                        nota: row.note ?? null,
                    })),
                prezente: attendances
                    .filter((row) => row.child?.id === child.id)
                    .map((row) => ({
                        data: toDay(row.classSession?.date),
                        grupa: row.classSession?.group?.name ?? null,
                        prezent: row.present,
                        tip: exportLabel('attendance', row.type),
                    })),
                absenteAnuntate: absences
                    .filter((row) => row.child?.id === child.id)
                    .map((row) => ({
                        data: toDay(row.classSession?.date),
                        motiv: row.reason ?? null,
                        inTermen: row.inTime,
                        anuntatLa: row.createdAt?.toISOString() ?? null,
                        // The move is the half of the notice the office wrote, and the half a family
                        // acts on: it was missing from the copy (QA of 27 September 2026).
                        mutatLa: row.replacementSession
                            ? {
                                  data: toDay(row.replacementSession.date),
                                  ora: row.replacementSession.startTime?.slice(0, 5) ?? null,
                                  grupa: row.replacementSession.group?.name ?? null,
                              }
                            : null,
                    })),
                corecturiDeSedinte: overrides
                    .filter((row) => row.child?.id === child.id)
                    .map((row) => ({ luna: row.monthIssued, sedinte: row.sessions, motiv: row.reason ?? null })),
                // Only what the office has sent — the review of 25 September 2026. A document still
                // `new` has been seen by nobody: a file saved into the wrong folder is another child's
                // work under this child's name, and every other read a parent has — the list, the
                // link, the archive — already stops at `sent`. The rest is a number, not a list.
                proiecte: projects
                    .filter((row) => row.child?.id === child.id && row.status === ProjectStatus.SENT)
                    .map((row) => ({
                        titlu: row.title,
                        descriere: row.description ?? null,
                        realizatLa: toDay(row.capturedOn),
                        stare: exportLabel('project', row.status),
                        trimisLa: row.sentAt?.toISOString() ?? null,
                        // The address it went to, when that is one of this family's. A document sent to
                        // one family and then moved to this child (E14 S7) was sent to somebody else.
                        trimisLaAdresa: row.sentToEmail && sameAddress(row.sentToEmail, profile.email) ? row.sentToEmail : null,
                        fisiere: (row.versions ?? []).flatMap((version) => (version.files ?? []).map((file) => file.originalName)),
                        legaturi: (row.links ?? []).map((link) => ({ eticheta: link.label, adresa: link.url })),
                    })),
                proiecteInVerificare: projects.filter((row) => row.child?.id === child.id && row.status !== ProjectStatus.SENT).length,
                // E07/S2: every consent, the ones taken back included — "when did we allow it, and
                // when did we stop" is the question a family asking for its record would have.
                acorduriPentruLucrari: consents
                    .filter((row) => row.child?.id === child.id)
                    .map((row) => ({
                        scop: exportLabel('consentPurpose', row.purpose),
                        versiuneaTextului: row.textVersion,
                        datLa: row.grantedAt?.toISOString() ?? null,
                        datPrin: exportLabel('consentChannel', row.grantedVia),
                        retrasLa: row.revokedAt?.toISOString() ?? null,
                        retrasPrin: exportLabel('consentChannel', row.revokedVia),
                    })),
            })),
            facturi: invoices.map((invoice) => ({
                luna: invoice.monthIssued,
                suma: invoice.amount,
                emisaLa: toDay(invoice.dateIssued),
                stare: exportLabel('invoice', invoice.status),
                // E16/S2: the fiscal document SmartBill issued for it, when there is one. The public
                // link is the family's own invoice — it opens without a login, so it is theirs to have.
                facturaFiscala:
                    invoice.fiscalSeries && invoice.fiscalNumber
                        ? {
                              serie: invoice.fiscalSeries,
                              numar: invoice.fiscalNumber,
                              emisaLa: invoice.fiscalIssuedAt?.toISOString() ?? null,
                              pdf: invoice.fiscalViewUrl ?? null,
                          }
                        : null,
                plati: payments
                    .filter((payment) => payment.invoice?.id === invoice.id)
                    .map((payment) => ({
                        suma: payment.amount,
                        metoda: exportLabel('paymentMethod', payment.method),
                        stare: exportLabel('payment', payment.status),
                        data: toDay(payment.date),
                        referinta: payment.externalReference ?? null,
                        // E16/S5: the receipt SmartBill numbered for a cash payment — a document the
                        // family was handed, so theirs to have back.
                        chitantaFiscala:
                            payment.fiscalReceiptSeries && payment.fiscalReceiptNumber ? `${payment.fiscalReceiptSeries} ${payment.fiscalReceiptNumber}` : null,
                        dinExtras: fromStatement(statementLines.find((line) => line.payment?.id === payment.id)),
                    })),
            })),
            incasariNeinregistrate: statementLines.filter((line) => !paymentIds.includes(line.payment?.id ?? 0)).map(statementLineOf),
            sumeStabilite: customAmounts.map((row) => ({ luna: row.monthIssued, suma: row.amount })),
            reduceri: discounts.map((discount) => ({
                nume: discount.name,
                tip: exportLabel('discount', discount.type),
                valoare: discount.value,
                luna: discount.monthIssued,
            })),
            solicitari: leads.map((lead) => ({
                stare: exportLabel('lead', lead.status),
                sursa: exportLabel('leadSource', lead.source),
                copil: `${lead.childFirstName} ${lead.childLastName}`.trim(),
                dataNasteriiCopilului: toDay(lead.childBirthDate),
                experienta: lead.experience ?? null,
                probaTinutaLa: lead.trialHeldAt?.toISOString() ?? null,
                creatLa: lead.createdAt?.toISOString() ?? null,
                // The office's own lines about the family are part of what the school holds about it
                // (GDPR art. 15), like the note on a rejected account — and the copy left them out
                // (QA of 27 September 2026).
                noteleBiroului: lead.notes ?? null,
                motivulInchiderii: lead.lostReason ?? null,
                urmatorulPasLa: toDay(lead.nextActionAt),
            })),
            mesajePrimite: messages.map((message) => ({
                subiect: message.subject,
                trimisLa: message.sentAt?.toISOString() ?? null,
                stare: exportLabel('message', message.status),
            })),
        };
    }
}

/**
 * A `date` column as the day it means.
 *
 * TypeORM hands a `date` column back as `'2026-03-01'` on one path and as a `Date` on another —
 * the same split `diffFields` deals with in the audit log. Going through `toISOString()` would also
 * be the one-day bug CLAUDE.md warns about, east of Greenwich.
 */
function toDay(value: Date | string | null | undefined): string | null {
    if (value === null || value === undefined) return null;
    if (typeof value === 'string') return value.slice(0, 10);
    const year = value.getFullYear();
    const month = String(value.getMonth() + 1).padStart(2, '0');
    const day = String(value.getDate()).padStart(2, '0');
    return `${year}-${month}-${day}`;
}

/** The statement line a payment was recorded from, as the bank wrote it; `null` when there is none. */
function fromStatement(line: BankStatementLine | undefined): ExportedPayment['dinExtras'] {
    return line ? statementLineOf(line) : null;
}

function statementLineOf(line: BankStatementLine): ExportedStatementLine {
    return {
        data: toDay(line.bookedOn),
        suma: line.amount,
        platitor: line.counterparty,
        contPlatitor: line.payerIban,
        detalii: line.description,
        referintaBanca: line.bankReference,
    };
}
