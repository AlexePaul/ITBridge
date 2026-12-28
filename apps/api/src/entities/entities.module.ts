import { Module } from '@nestjs/common';
import { TypeOrmModule } from '@nestjs/typeorm';
import { AuditLog } from './audit-log.entity';
import { User } from './user.entity';
import { Profile } from './profile.entity';
import { Child } from './child.entity';
import { Group } from './group.entity';
import { Attendance } from './attendance.entity';
import { ClassSession } from './class-session.entity';
import { Invoice } from './invoice.entity';
import { Payment } from './payment.entity';
import { Discount } from './discount.entity';
import { Session } from './session.entity';
import { Location } from './location.entity';
import { Room } from './room.entity';
import { OutboxMessage } from './outbox-message.entity';
import { MailTemplate } from './mail-template.entity';
import { AbsenceNotice } from './absence-notice.entity';
import { FamilyMonthAmount } from './family-month-amount.entity';
import { SessionCountOverride } from './session-count-override.entity';
import { EmailConfirmation } from './email-confirmation.entity';
import { PasswordReset } from './password-reset.entity';
import { AccountClaim } from './account-claim.entity';
import { Enrollment } from './enrollment.entity';
import { WaitlistEntry } from './waitlist-entry.entity';
import { NonTeachingPeriod } from './non-teaching-period.entity';
import { Project } from './project.entity';
import { ProjectVersion } from './project-version.entity';
import { ProjectFile } from './project-file.entity';
import { ProjectLink } from './project-link.entity';
import { UnassignedFile } from './unassigned-file.entity';
import { AgentStatus } from './agent-status.entity';
import { Announcement } from './announcement.entity';
import { Lead } from './lead.entity';
import { DocumentAcceptance } from './document-acceptance.entity';
import { BankStatementLine } from './bank-statement-line.entity';
import { PublicationConsent } from './publication-consent.entity';
import { ErrorReport } from './error-report.entity';
import { ErrorReference } from './error-reference.entity';
import { PushSubscription } from './push-subscription.entity';
import { BillingSettings } from './billing-settings.entity';

@Module({
    imports: [
        TypeOrmModule.forFeature([
            AuditLog,
            User,
            Profile,
            Child,
            Group,
            Attendance,
            ClassSession,
            Invoice,
            Payment,
            Discount,
            Session,
            Location,
            Room,
            OutboxMessage,
            MailTemplate,
            AbsenceNotice,
            FamilyMonthAmount,
            SessionCountOverride,
            EmailConfirmation,
            PasswordReset,
            AccountClaim,
            Enrollment,
            WaitlistEntry,
            NonTeachingPeriod,
            Project,
            ProjectVersion,
            ProjectFile,
            ProjectLink,
            UnassignedFile,
            AgentStatus,
            Announcement,
            Lead,
            DocumentAcceptance,
            BankStatementLine,
            PublicationConsent,
            ErrorReport,
            ErrorReference,
            PushSubscription,
            BillingSettings,
        ]),
    ],
    exports: [TypeOrmModule],
})
export class EntitiesModule {}
