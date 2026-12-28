/**
 * Type-level checks between the TypeORM entities and the contract in `@itbridge/types`.
 *
 * This file exports nothing executable and is imported from nowhere — it exists purely so that
 * `pnpm typecheck` fails when an entity changes without the wire format being updated. Without it
 * the contract would only catch drift coming from the frontend: the backend could rename a field
 * and `packages/types` would go on describing a reality that no longer exists.
 *
 * `Serialized<T>` turns `Date` into a string, because that is what `JSON.stringify` does on the way
 * out of a controller. The check is "the entity covers the contract", not equality: entities carry
 * relations and internal fields (`passwordHash`, `attendances`) that never leave through the API.
 */
import type { Serialized } from '@itbridge/types';
import type * as Wire from '@itbridge/types';

import type { User } from './entities/user.entity';
import type { Profile } from './entities/profile.entity';
import type { Child } from './entities/child.entity';
import type { Group } from './entities/group.entity';
import type { Enrollment } from './entities/enrollment.entity';
import type { PublicInvoice } from './modules/invoice/public-invoice.service';
import type { InvoiceWorksheet, InvoiceWorksheetRow } from './modules/invoice/invoice.service';
import type { Overview } from './modules/dashboard/overview.service';
import type { FinanceReport } from './modules/dashboard/finance-report.service';
import type { OccupancyReport } from './modules/dashboard/occupancy-report.service';
import type { EarlySignals } from './modules/dashboard/early-signals.service';
import type { AnnouncementDetail, AnnouncementPreview, AnnouncementResult, AnnouncementSummary } from './modules/announcement/announcement.service';
import type { PendingSummary } from './modules/project/project.service';
import type { ReferralReward } from './modules/discount/discount.rules';
import type { LoginBlockView } from './modules/auth/login-block.service';
import type { FamilyDiscount } from './modules/discount/discount.service';
import type { PaymentDetails } from './modules/invoice/invoice.controller';
import type { AnnouncementAudience } from './enum/announcement-audience.enum';
import type { LeadChannel, LeadSource } from './enum/lead-source.enum';
import type { LeadStatus } from './enum/lead-status.enum';
import type { LeadFunnel } from './modules/lead/lead-funnel.service';
import type { LeadFollowUp, LeadSummary } from './modules/lead/lead.service';
import type { TrialBookingResult, TrialSlot } from './modules/lead/trial-booking.service';
import type { MessageKind } from './enum/message-kind.enum';
import type { WaitlistEntry } from './entities/waitlist-entry.entity';
import type { NonTeachingPeriod } from './entities/non-teaching-period.entity';
import type { Location } from './entities/location.entity';
import type { Room } from './entities/room.entity';
import type { Attendance } from './entities/attendance.entity';
import type { ClassSession } from './entities/class-session.entity';
import type { ClassAnnouncement } from './modules/class-session/class-announcement.service';
import type { RescheduleWindowsResult } from './modules/class-session/reschedule.service';
import type { Invoice, InvoiceFiscalStatus } from './entities/invoice.entity';
import type { AutoInvoicingStatus } from './modules/invoice/auto-invoicing.service';
import type { SmartBillMode } from './modules/smartbill/smartbill.config';
import type { FiscalQueueStatus } from './modules/invoice/fiscal-issuing.service';
import type { FamilyWithoutClient, PastedClientsResult } from './modules/invoice/smartbill-client.service';
import type { FiscalDivergenceReport } from './modules/invoice/fiscal-divergence.service';
import type { DivergenceReason } from './modules/invoice/fiscal-divergence.rules';
import type { StatementImportResult, StatementLinesPage } from './modules/reconciliation/reconciliation.service';
import type { MatchConfidence } from './modules/reconciliation/statement-matching.rules';
import type { PendingAccount, RejectedAccount } from './modules/user/account-approval.service';
import type { SuspendedAccount } from './modules/user/account-suspension.service';
import type { FamilyRetention, RetentionSchedule } from './modules/privacy/retention.service';
import type { RetentionHold } from './modules/privacy/retention.rules';
import type { ChildConsents, ConsentInForce, FamilyConsents, PublicationConsentRecord } from './modules/privacy/publication-consent.service';
import type { PublicationConsent } from './entities/publication-consent.entity';
import type { PublicationPurpose } from './enum/publication-purpose.enum';
import type { ConsentChannel } from './enum/consent-channel.enum';
import type { Payment, PaymentFiscalStatus } from './entities/payment.entity';
import type { PaymentFiscalQueueStatus } from './modules/payment/payment-fiscal.service';
import type { PaymentMethod } from './enum/payment-method.enum';
import type { PaymentStatus } from './enum/payment-status.enum';
import type { Discount } from './entities/discount.entity';
import type { DiscountType } from './enum/discount-type.enum';
import type { Project } from './entities/project.entity';
import type { ProjectVersion } from './entities/project-version.entity';
import type { ProjectFile } from './entities/project-file.entity';
import type { ProjectLink } from './entities/project-link.entity';
import type { UnassignedFile } from './entities/unassigned-file.entity';
import type { AgentStatus } from './entities/agent-status.entity';
import type { Weekday } from './enum/weekday.enum';
import type { AttendanceType } from './enum/attendance-type.enum';
import type { ClassSessionStatus } from './enum/class-session-status.enum';
import type { Role } from './enum/role.enum';
import type { ApprovalStatus } from './enum/approval-status.enum';
import type { EnrollmentStatus } from './enum/enrollment-status.enum';
import type { WaitlistStatus } from './enum/waitlist-status.enum';
import type { ProjectStatus } from './enum/project-status.enum';
import type { ProjectSource } from './enum/project-source.enum';
import type { UnassignedFileReason } from './enum/unassigned-file-reason.enum';
import type { OutboxMessage } from './entities/outbox-message.entity';
import type { OutboxStatus } from './enum/outbox-status.enum';
import type { DeliveryFailureReason } from './enum/delivery-failure-reason.enum';
import type { LegalDocument } from './enum/legal-document.enum';
import type { AuthService } from './modules/auth/auth.service';
import type { ErrorReportSummary, ErrorReportView } from './modules/error-report/error-report.service';
import type { ErrorSource } from './enum/error-source.enum';
import type { ClientErrorDto, ClientErrorKind } from './modules/error-report/dto/client-error.dto';
import type { ErrorReportState } from './modules/error-report/dto/query-error-reports.dto';
import type { SystemStatus } from './modules/health/system-status.service';
import type { SystemNote, SystemNoteCode } from './modules/health/system-status.rules';

/** Fails compilation when `Actual` does not satisfy `Expected` on the shared fields. */
type Covers<Expected, Actual> = Actual extends Expected ? true : { missingOrMismatched: Expected };

type Check<Expected, Actual extends Expected> = Covers<Expected, Actual>;

// Each line compiles only if the serialized entity covers the shape from the contract.
type _User = Check<Pick<Wire.User, 'id' | 'username' | 'role'>, Pick<Serialized<User>, 'id' | 'username' | 'role'>>;
type _ApprovalStatus = Check<Wire.ApprovalStatus, ApprovalStatus>;
// E22/S4. Both directions through `${Enum}`, like the other literal unions: a document added on one
// side and not the other is the version a family never accepted, or one the portal never asks for.
type _LegalDocument = Check<Wire.LegalDocumentKey, `${LegalDocument}`>;
type _LegalDocumentBack = Check<`${LegalDocument}`, Wire.LegalDocumentKey>;
type _Profile = Check<Pick<Wire.ProfileSummary, 'id' | 'firstName' | 'lastName'>, Pick<Serialized<Profile>, 'id' | 'firstName' | 'lastName'>>;
// E04/S5: the withdrawal day travels as the `date` column's text, `YYYY-MM-DD`.
type _ProfileWithdrawal = Check<Required<Pick<Wire.ProfileSummary, 'withdrawnAt'>>, Pick<Serialized<Profile>, 'withdrawnAt'>>;
type _ProfileEmergency = Check<
    Pick<Wire.ProfileSummary, 'emergencyContactName' | 'emergencyContactRelation' | 'emergencyContactPhone'>,
    Pick<Serialized<Profile>, 'emergencyContactName' | 'emergencyContactRelation' | 'emergencyContactPhone'>
>;
type _ProfileSecondParent = Check<
    Pick<
        Wire.ProfileSummary,
        'relation' | 'secondFirstName' | 'secondLastName' | 'secondPhone' | 'secondEmail' | 'secondRelation' | 'messagesToSecond' | 'smartBillClient'
    >,
    Pick<
        Serialized<Profile>,
        'relation' | 'secondFirstName' | 'secondLastName' | 'secondPhone' | 'secondEmail' | 'secondRelation' | 'messagesToSecond' | 'smartBillClient'
    >
>;
type _Child = Check<Pick<Wire.Child, 'id' | 'firstName' | 'lastName' | 'birthDate'>, Pick<Serialized<Child>, 'id' | 'firstName' | 'lastName' | 'birthDate'>>;
type _Group = Check<Omit<Wire.Group, never>, Omit<Serialized<Group>, 'children'>>;
type _Location = Check<Omit<Wire.Location, never>, Omit<Serialized<Location>, 'rooms'>>;
type _Room = Check<Omit<Wire.Room, never>, Omit<Serialized<Room>, 'groups'>>;

// E11/S1 and S3. The status checks are the load-bearing ones: the wire types are unions of literals
// while the entities use enums, so these lines are what stops a status added on one side from
// silently not existing on the other.
// The worksheet row is assembled in the service rather than serialized from an entity, so the
// check here is that the two descriptions of it agree — the backend's own interface against the
// wire's. Without it the screen and the endpoint could drift a field apart in silence.
type _InvoiceWorksheetRow = Check<Wire.InvoiceWorksheetRow, InvoiceWorksheetRow>;
type _PublicInvoice = Check<Wire.PublicInvoice, PublicInvoice>;
type _InvoiceWorksheet = Check<Wire.InvoiceWorksheet, InvoiceWorksheet>;
// E12/S2. The dates are `date` columns, which the driver hands back as strings — the same shape the
// wire has — so this check is about the fields existing, not about `Serialized` converting them.
type _NonTeachingPeriod = Check<
    Pick<Wire.NonTeachingPeriod, 'id' | 'name' | 'startDate' | 'endDate' | 'classesOptional'>,
    Pick<Serialized<NonTeachingPeriod>, 'id' | 'name' | 'startDate' | 'endDate' | 'classesOptional'>
>;
type _EnrollmentStatus = Check<Wire.EnrollmentStatus, EnrollmentStatus>;
type _WaitlistStatus = Check<Wire.WaitlistStatus, WaitlistStatus>;
type _Enrollment = Check<
    Pick<Wire.Enrollment, 'id' | 'status' | 'startDate' | 'endDate' | 'trialUntil' | 'exitReason' | 'contractSignedAt'>,
    Pick<Serialized<Enrollment>, 'id' | 'status' | 'startDate' | 'endDate' | 'trialUntil' | 'exitReason' | 'contractSignedAt'>
>;
type _WaitlistEntry = Check<
    Pick<Wire.WaitlistEntry, 'id' | 'status' | 'createdAt' | 'offeredAt' | 'respondBy' | 'note'>,
    Pick<Serialized<WaitlistEntry>, 'id' | 'status' | 'createdAt' | 'offeredAt' | 'respondBy' | 'note'>
>;
type _ClassSession = Check<Omit<Wire.ClassSession, never>, Omit<Serialized<ClassSession>, 'attendances'>>;
// A computed shape rather than an entity, so the service's own result type is what is checked —
// there is no row for `Serialized` to read. The enum on `source.status` is compared through the
// template literal, exactly as `_ClassSessionStatus` below does it.
type _RescheduleWindows = Check<Wire.RescheduleWindows, RescheduleWindowsResult>;

// E14. Checked field by field rather than whole, because the entity carries several things that
// never leave: `classSession`, `uploadedBy`, the reassignment trail, and the outbox row id. The
// storage key is not among them and is not a field at all — it is derived by `projectFileKey`.
type _Project = Check<
    Pick<Wire.Project, 'id' | 'publicId' | 'title' | 'description' | 'capturedOn' | 'hasThumbnail' | 'sentAt' | 'sentToEmail' | 'createdAt'>,
    Pick<Serialized<Project>, 'id' | 'publicId' | 'title' | 'description' | 'capturedOn' | 'hasThumbnail' | 'sentAt' | 'sentToEmail' | 'createdAt'>
>;
type _ProjectVersion = Check<
    Pick<Wire.ProjectVersion, 'id' | 'versionNumber' | 'createdAt'>,
    Pick<Serialized<ProjectVersion>, 'id' | 'versionNumber' | 'createdAt'>
>;
type _ProjectFile = Check<
    Pick<Wire.ProjectFile, 'id' | 'originalName' | 'contentType' | 'sizeBytes' | 'createdAt'>,
    Pick<Serialized<ProjectFile>, 'id' | 'originalName' | 'contentType' | 'sizeBytes' | 'createdAt'>
>;
type _ProjectLink = Check<Pick<Wire.ProjectLink, 'id' | 'label' | 'url'>, Pick<Serialized<ProjectLink>, 'id' | 'label' | 'url'>>;
type _UnassignedFile = Check<
    Pick<Wire.UnassignedFile, 'id' | 'relativePath' | 'fileName' | 'sizeBytes' | 'reportedAt' | 'resolvedAt'>,
    Pick<Serialized<UnassignedFile>, 'id' | 'relativePath' | 'fileName' | 'sizeBytes' | 'reportedAt' | 'resolvedAt'>
>;
type _AgentStatus = Check<Omit<Wire.AgentStatus, never>, Omit<Serialized<AgentStatus>, never>>;

// The enums have to agree value for value, not merely be enums of the same shape. Two independent
// declarations of "ISO weekday" would otherwise be free to drift — one starting at 0, say.
type _Weekday = Check<Wire.Weekday, Weekday>;
type _WeekdayBack = Check<Weekday, Wire.Weekday>;
// These two and the two below go through `${Enum}` for the same reason E14's three do, further
// down: the contract side is a union of literals, and an enum is nominal, so neither direction of
// `extends` holds between them however identical the values are.
type _AttendanceType = Check<Wire.AttendanceType, `${AttendanceType}`>;
type _AttendanceTypeBack = Check<`${AttendanceType}`, Wire.AttendanceType>;
type _ClassAnnouncement = Check<Wire.ClassAnnouncement, Serialized<ClassAnnouncement>>;
type _ClassSessionStatus = Check<Wire.ClassSessionStatus, `${ClassSessionStatus}`>;
type _ClassSessionStatusBack = Check<`${ClassSessionStatus}`, Wire.ClassSessionStatus>;
type _Role = Check<Wire.Role, Role>;
// E14's three are compared through `${Enum}` — the union of the enum's *values* — because the
// contract side is a union of literals, not an enum, and a TypeScript enum is nominal: neither
// direction of `extends` holds between the two however identical the values are. The template
// literal collapses the enum to exactly the strings that go on the wire, which is the thing that
// actually has to match. Nothing new in `@itbridge/types` may be an enum; see CLAUDE.md for the
// prebundler failure that rule comes from.
type _ProjectStatus = Check<Wire.ProjectStatus, `${ProjectStatus}`>;
type _ProjectStatusBack = Check<`${ProjectStatus}`, Wire.ProjectStatus>;
type _ProjectSource = Check<Wire.ProjectSource, `${ProjectSource}`>;
type _ProjectSourceBack = Check<`${ProjectSource}`, Wire.ProjectSource>;
type _UnassignedFileReason = Check<Wire.UnassignedFileReason, `${UnassignedFileReason}`>;
type _UnassignedFileReasonBack = Check<`${UnassignedFileReason}`, Wire.UnassignedFileReason>;
type _RoleBack = Check<Role, Wire.Role>;
// `date` and `startTime` used to be checked here. They are on the session now, not on the mark.
type _Attendance = Check<Pick<Wire.Attendance, 'id' | 'type' | 'present'>, Pick<Serialized<Attendance>, 'id' | 'type' | 'present'>>;
type _Invoice = Check<
    Pick<Wire.Invoice, 'id' | 'publicId' | 'whatsappOpenedAt' | 'amount' | 'dateIssued' | 'monthIssued' | 'status'>,
    Pick<Serialized<Invoice>, 'id' | 'publicId' | 'whatsappOpenedAt' | 'amount' | 'dateIssued' | 'monthIssued' | 'status'>
>;
// E16/S2. The fiscal status is a union on the wire and an enum here, compared through the template
// literal like every other pair; the reference fields are compared as they serialise.
type _InvoiceFiscal = Check<
    Omit<Pick<Wire.Invoice, InvoiceFiscalWireFields>, 'fiscalStatus'> & { fiscalStatus: `${InvoiceFiscalStatus}` | null },
    Omit<Pick<Serialized<Invoice>, InvoiceFiscalWireFields>, 'fiscalStatus'> & { fiscalStatus: `${InvoiceFiscalStatus}` | null }
>;
type InvoiceFiscalWireFields =
    | 'fiscalStatus'
    | 'fiscalSeries'
    | 'fiscalNumber'
    | 'fiscalDocumentUrl'
    | 'fiscalViewUrl'
    | 'fiscalIssuedAt'
    | 'fiscalLastError'
    | 'fiscalExpectedNumber'
    | 'fiscalPaidAmount'
    | 'fiscalTotalAmount'
    | 'fiscalCheckedAt';
type _InvoiceFiscalStatus = Check<Wire.InvoiceFiscalStatus, `${InvoiceFiscalStatus}`>;
type _InvoiceFiscalStatusBack = Check<`${InvoiceFiscalStatus}`, Wire.InvoiceFiscalStatus>;
type _AutoInvoicingStatus = Check<Wire.AutoInvoicingStatus, Serialized<AutoInvoicingStatus>>;
type _SmartBillMode = Check<Wire.SmartBillMode, SmartBillMode>;
type _SmartBillModeBack = Check<SmartBillMode, Wire.SmartBillMode>;
type _FamilyWithoutClient = Check<Wire.FamilyWithoutClient, Serialized<FamilyWithoutClient>>;
type _PastedClientsResult = Check<Wire.PastedClientsResult, Serialized<PastedClientsResult>>;
type _FiscalQueueStatus = Check<Wire.FiscalQueueStatus, Serialized<FiscalQueueStatus>>;
type _DivergenceReason = Check<Wire.DivergenceReason, DivergenceReason>;
type _DivergenceReasonBack = Check<DivergenceReason, Wire.DivergenceReason>;
type _FiscalDivergenceReport = Check<Wire.FiscalDivergenceReport, Serialized<FiscalDivergenceReport>>;
// E16/S8: the bank statement's side of reconciliation.
type _StatementImportResult = Check<Wire.StatementImportResult, Serialized<StatementImportResult>>;
type _StatementLinesPage = Check<Wire.StatementLinesPage, Serialized<StatementLinesPage>>;
type _MatchConfidence = Check<Wire.MatchConfidence, MatchConfidence>;
type _MatchConfidenceBack = Check<MatchConfidence, Wire.MatchConfidence>;
// Terms §4.7: the account's own acceptance record. The document enum is nominal, so both sides are
// compared with the key as the literal string it is on the wire.
type LegalRecordRow = Serialized<Awaited<ReturnType<AuthService['legalRecord']>>>;
type LegalRecordRowWire = {
    inForce: { document: `${LegalRecordRow['inForce'][number]['document']}`; version: LegalRecordRow['inForce'][number]['version'] }[];
    accepted: {
        document: `${LegalRecordRow['accepted'][number]['document']}`;
        version: LegalRecordRow['accepted'][number]['version'];
        acceptedAt: LegalRecordRow['accepted'][number]['acceptedAt'];
    }[];
};
type _LegalRecord = Check<Wire.LegalRecord, LegalRecordRowWire>;
// E11 S2, review of 26 September 2026: registration answers with tokens, or with a claim link sent.
// Review of 26 September 2026: the approvals queue and the refused list the office looks again from.
type _PendingAccount = Check<Wire.PendingAccount, Serialized<PendingAccount>>;
type _RejectedAccount = Check<Wire.RejectedAccount, Serialized<RejectedAccount>>;
// Terms §14: the suspended accounts, with the day and the reason the family was mailed.
type _SuspendedAccount = Check<Wire.SuspendedAccount, Serialized<SuspendedAccount>>;
// Terms §4.5: the sessions list, with the caller's own marked.
type _ActiveSessions = Check<Wire.ActiveSession[], Serialized<Awaited<ReturnType<AuthService['listSessions']>>>>;
type _RegisterResponse = Check<Wire.RegisterResponse, Serialized<Awaited<ReturnType<AuthService['register']>>>>;
type _LegalRecordBack = Check<LegalRecordRowWire, Wire.LegalRecord>;
// E22/S3: the retention term, as the office's list and the family page read it.
type _RetentionSchedule = Check<Wire.RetentionSchedule, Serialized<RetentionSchedule>>;
type _FamilyRetention = Check<Wire.FamilyRetention, Serialized<FamilyRetention>>;
type _RetentionHold = Check<Wire.RetentionHold, RetentionHold>;
type _RetentionHoldBack = Check<RetentionHold, Wire.RetentionHold>;
// E07/S2: a consent is a row from grant to withdrawal, and the record on the wire is that row.
type _PublicationPurpose = Check<Wire.PublicationPurpose, `${PublicationPurpose}`>;
type _PublicationPurposeBack = Check<`${PublicationPurpose}`, Wire.PublicationPurpose>;
type _ConsentChannel = Check<Wire.ConsentChannel, `${ConsentChannel}`>;
type _ConsentChannelBack = Check<`${ConsentChannel}`, Wire.ConsentChannel>;
type _PublicationConsentRow = Check<
    Wire.PublicationConsentRecord,
    Pick<Serialized<PublicationConsent>, 'id' | 'purpose' | 'textVersion' | 'grantedAt' | 'grantedVia' | 'revokedAt' | 'revokedVia'>
>;
type _PublicationConsentRecord = Check<Wire.PublicationConsentRecord, PublicationConsentRecord>;
type _ChildConsents = Check<Wire.ChildConsents, ChildConsents>;
type _FamilyConsents = Check<Wire.FamilyConsents, FamilyConsents>;
type _ConsentInForce = Check<Wire.ConsentInForce, ConsentInForce>;
type _Payment = Check<
    Pick<Wire.Payment, 'id' | 'amount' | 'method' | 'status' | 'date' | 'externalReference' | 'notes' | 'createdAt'>,
    Pick<Serialized<Payment>, 'id' | 'amount' | 'method' | 'status' | 'date' | 'externalReference' | 'notes' | 'createdAt'>
>;
// E16/S5: where the payment stands with SmartBill, both ways — a field the screen reads and the row
// does not carry, or the other way round, is the divergence this file exists to catch.
type PaymentFiscalWireFields = 'fiscalStatus' | 'fiscalReceiptSeries' | 'fiscalReceiptNumber' | 'fiscalRecordedAt' | 'fiscalLastError' | 'fiscalExpectedNumber';
type PaymentFiscalWire = Omit<Pick<Wire.Payment, PaymentFiscalWireFields>, 'fiscalStatus'> & { fiscalStatus: `${PaymentFiscalStatus}` | null };
type PaymentFiscalRow = Omit<Pick<Serialized<Payment>, PaymentFiscalWireFields>, 'fiscalStatus'> & { fiscalStatus: `${PaymentFiscalStatus}` | null };
type _PaymentFiscal = Check<PaymentFiscalWire, PaymentFiscalRow>;
type _PaymentFiscalBack = Check<PaymentFiscalRow, PaymentFiscalWire>;
type _PaymentFiscalStatus = Check<Wire.PaymentFiscalStatus, `${PaymentFiscalStatus}`>;
type _PaymentFiscalStatusBack = Check<`${PaymentFiscalStatus}`, Wire.PaymentFiscalStatus>;
type _PaymentFiscalQueueStatus = Check<Wire.PaymentFiscalQueueStatus, Serialized<PaymentFiscalQueueStatus>>;
// `recordedBy` is deliberately not compared field-for-field: the entity holds a `User` relation,
// but the service selects only `id` and `username` onto the wire — never the credentials row — and
// the contract describes the wire.
type _PaymentMethod = Check<Wire.PaymentMethod, `${PaymentMethod}`>;
type _PaymentMethodBack = Check<`${PaymentMethod}`, Wire.PaymentMethod>;
type _PaymentStatus = Check<Wire.PaymentStatus, `${PaymentStatus}`>;
type _PaymentStatusBack = Check<`${PaymentStatus}`, Wire.PaymentStatus>;
type _Discount = Check<Pick<Wire.Discount, 'id' | 'name' | 'value' | 'monthIssued'>, Pick<Serialized<Discount>, 'id' | 'name' | 'value' | 'monthIssued'>>;
// Through `${Enum}`, like the other literal unions: an enum is nominal, so neither direction of
// `extends` holds between it and the strings it puts on the wire.
type _DiscountType = Check<Wire.DiscountType, `${DiscountType}`>;
type _DiscountTypeBack = Check<`${DiscountType}`, Wire.DiscountType>;
// E20/S5's one-press reward answers with its whole state, so the month list is checked both ways:
// a screen renders `−` from it, and would render the button wrong if the shape drifted.
type _ReferralReward = Check<Wire.ReferralReward, Serialized<ReferralReward>>;
type _ReferralRewardBack = Check<Serialized<ReferralReward>, Wire.ReferralReward>;
type _LoginBlock = Check<Wire.LoginBlock, LoginBlockView>;
type _LoginBlockBack = Check<LoginBlockView, Wire.LoginBlock>;
// Terms §11.4 and §11.3: what the portal's payments page reads about discounts and transfers.
type _FamilyDiscount = Check<Wire.FamilyDiscount, Serialized<FamilyDiscount>>;
type _PaymentDetails = Check<Wire.PaymentDetails, Serialized<PaymentDetails>>;
type _PaymentDetailsBack = Check<Serialized<PaymentDetails>, Wire.PaymentDetails>;

// E17/S5 gave the outbox a read surface, so the two statuses it puts on the wire are checked here.
// The row itself is compared loosely — `DeliveryRecord` is the queue's shape minus the fields the
// dispatcher owns (`nextAttemptAt`, `dedupeKey`, `attachments`), which the screen has no use for.
type _DeliveryStatus = Check<Wire.DeliveryStatus, `${OutboxStatus}`>;
type _DeliveryStatusBack = Check<`${OutboxStatus}`, Wire.DeliveryStatus>;
type _DeliveryFailureReason = Check<Wire.DeliveryFailureReason, `${DeliveryFailureReason}`>;
type _DeliveryFailureReasonBack = Check<`${DeliveryFailureReason}`, Wire.DeliveryFailureReason>;
type _DeliveryRecord = Check<
    Pick<Wire.DeliveryRecord, 'id' | 'to' | 'subject' | 'bodyText' | 'attempts' | 'lastError'>,
    Pick<Serialized<OutboxMessage>, 'id' | 'to' | 'subject' | 'bodyText' | 'attempts' | 'lastError'>
>;

// The rest of `OutboxMessage` has no entry here on purpose: nothing serves it. It is an internal queue, drained
// by a scheduler, and E17/S3 is explicit that the operation which queues a message does not wait
// for it. The delivery record an admin reads is E17/S5, and that is when it acquires a wire shape.

// E21/S2 and S4. The reports are service-shaped rather than entity-shaped, so the check is on the
// interfaces the services return: a field added to a month or a room on one side must appear on the
// other, or the page that reads it types against a figure that never arrives.
// E21/S1. The overview had no entry here at all until the „Mesaje nelivrate" tile of E17/S5 was
// found counting one thing and labelled another: nothing was checking that the shape the server
// builds is the shape the screen types against, so the two could drift in silence — which is the
// single failure this whole file exists to make impossible.
type _Overview = Check<Wire.Overview, Overview>;

type _FinanceReport = Check<Wire.FinanceReport, FinanceReport>;
type _OccupancyReport = Check<Wire.OccupancyReport, OccupancyReport>;
type _EarlySignals = Check<Wire.EarlySignals, EarlySignals>;

// E17/S8. Service-shaped, like the reports: what leaves the controller is an aggregate, so the
// check is on the interface the service returns rather than on the entity behind it.
type _PendingProjectsSummary = Check<Wire.PendingProjectsSummary, PendingSummary>;

// E17/S7. The announcement surface is service-shaped, like the reports: what leaves the controller
// is a summary assembled from an entity, a relation and a count over the queue, so checking the
// entity would check the wrong thing. `Serialized` turns `createdAt` into the string it becomes.
type _AnnouncementAudience = Check<Wire.AnnouncementAudience, `${AnnouncementAudience}`>;
type _AnnouncementAudienceBack = Check<`${AnnouncementAudience}`, Wire.AnnouncementAudience>;
type _AnnouncementKind = Check<Wire.AnnouncementKind, `${MessageKind}`>;
type _AnnouncementKindBack = Check<`${MessageKind}`, Wire.AnnouncementKind>;
type _AnnouncementPreview = Check<Wire.AnnouncementPreview, AnnouncementPreview>;
type _AnnouncementResult = Check<Wire.AnnouncementResult, AnnouncementResult>;
type _AnnouncementSummary = Check<Wire.AnnouncementSummary, Serialized<AnnouncementSummary>>;
// The detail's messages are the loose half: the screen wants a handful of columns off each outbox
// row, not the queue's own bookkeeping.
type _AnnouncementDetail = Check<
    Pick<Wire.AnnouncementDetail, 'id' | 'subject' | 'recipientCount' | 'declinedCount' | 'deliveries'>,
    Pick<Serialized<AnnouncementDetail>, 'id' | 'subject' | 'recipientCount' | 'declinedCount' | 'deliveries'>
>;

// E20/S1 to S4. Three enums and two service-shaped payloads.
//
// The enums are compared through `` `${Enum}` `` in both directions, like every other pair here: a
// TypeScript enum is nominal, so no sense of `extends` holds between it and a union of the very
// literals it produces. The template literal reduces it to exactly the strings that go on the wire.
type _LeadStatus = Check<Wire.LeadStatus, `${LeadStatus}`>;
type _LeadStatusBack = Check<`${LeadStatus}`, Wire.LeadStatus>;
type _LeadSource = Check<Wire.LeadSource, `${LeadSource}`>;
type _LeadSourceBack = Check<`${LeadSource}`, Wire.LeadSource>;
type _LeadChannel = Check<Wire.LeadChannel, `${LeadChannel}`>;
type _LeadChannelBack = Check<`${LeadChannel}`, Wire.LeadChannel>;

// The funnel and the slot list are assembled by their services rather than being entities, so the
// service's own return type is the honest thing to check.
type _LeadFunnel = Check<Wire.LeadFunnel, LeadFunnel>;
type _LeadFunnelBack = Check<LeadFunnel, Wire.LeadFunnel>;
type _TrialSlot = Check<Wire.TrialSlot, TrialSlot>;
type _TrialSlotBack = Check<TrialSlot, Wire.TrialSlot>;
// The booking's answer, both ways: the page prints the address from it (QA of 27 September 2026),
// and a field the service stopped sending would otherwise be an empty line on the success screen.
type _TrialBookingResult = Check<Wire.TrialBookingResult, TrialBookingResult>;
type _TrialBookingResultBack = Check<TrialBookingResult, Wire.TrialBookingResult>;

// `Serialized` again: the four `Date` columns on a lead leave the controller as strings, and the
// contract describes the wire.
type _LeadSummary = Check<Wire.LeadSummary, Serialized<LeadSummary>>;
type _LeadFollowUp = Check<Wire.LeadFollowUp, Serialized<LeadFollowUp>>;

// E06 S1: the error record, both ways. The source through `${Enum}`, like every other literal union.
type ErrorReportWire = Omit<Wire.ErrorReport, 'source'> & { source: `${ErrorSource}` };
type ErrorReportRow = Omit<Serialized<ErrorReportView>, 'source'> & { source: `${ErrorSource}` };
type _ErrorReport = Check<ErrorReportWire, ErrorReportRow>;
type _ErrorReportBack = Check<ErrorReportRow, ErrorReportWire>;
type _ErrorReportSummary = Check<Wire.ErrorReportSummary, ErrorReportSummary>;
type _ErrorSource = Check<Wire.ErrorSource, `${ErrorSource}`>;
type _ErrorSourceBack = Check<`${ErrorSource}`, Wire.ErrorSource>;
type _ErrorReportState = Check<Wire.ErrorReportState, ErrorReportState>;
type _ErrorReportStateBack = Check<ErrorReportState, Wire.ErrorReportState>;
type _ClientErrorKind = Check<Wire.ClientErrorKind, ClientErrorKind>;
type _ClientErrorKindBack = Check<ClientErrorKind, Wire.ClientErrorKind>;
type _ClientErrorReport = Check<Wire.ClientErrorReport, ClientErrorDto>;

// `/admin/sistem`: the configuration as the office reads it. Both directions, so a note code the API
// adds without a sentence on the screen fails here rather than showing a raw code.
type _SystemStatus = Check<Wire.SystemStatus, Serialized<SystemStatus>>;
type _SystemStatusBack = Check<Serialized<SystemStatus>, Wire.SystemStatus>;
type _SystemNote = Check<Wire.SystemNote, SystemNote>;
type _SystemNoteCode = Check<Wire.SystemNoteCode, SystemNoteCode>;
type _SystemNoteCodeBack = Check<SystemNoteCode, Wire.SystemNoteCode>;
type _ClientErrorReportBack = Check<ClientErrorDto, Wire.ClientErrorReport>;
