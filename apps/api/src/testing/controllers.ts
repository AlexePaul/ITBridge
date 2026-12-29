import { AuthController } from 'src/modules/auth/auth.controller';
import { ProfileController } from 'src/modules/profile/profile.controller';
import { ChildController } from 'src/modules/child/child.controller';
import { EnrollmentController } from 'src/modules/enrollment/enrollment.controller';
import { GroupController } from 'src/modules/group/group.controller';
import { LocationController } from 'src/modules/location/location.controller';
import { RoomController } from 'src/modules/room/room.controller';
import { ClassSessionController } from 'src/modules/class-session/class-session.controller';
import { AttendanceController } from 'src/modules/attendance/attendance.controller';
import { InvoiceController } from 'src/modules/invoice/invoice.controller';
import { SmartBillClientController } from 'src/modules/invoice/smartbill-client.controller';
import { PublicInvoiceController } from 'src/modules/invoice/public-invoice.controller';
import { PaymentController } from 'src/modules/payment/payment.controller';
import { DiscountController } from 'src/modules/discount/discount.controller';
import { HealthController } from 'src/modules/health/health.controller';
import { SystemStatusController } from 'src/modules/health/system-status.controller';
import { ProjectController } from 'src/modules/project/project.controller';
import { AgentController } from 'src/modules/project/agent.controller';
import { MailTemplateController } from 'src/modules/mail/mail-template.controller';
import { DeliveryLogController } from 'src/modules/mail/delivery-log.controller';
import { UnsubscribeController } from 'src/modules/mail/unsubscribe.controller';
import { OverviewController } from 'src/modules/dashboard/overview.controller';
import { ReportsController } from 'src/modules/dashboard/reports.controller';
import { AnnouncementController } from 'src/modules/announcement/announcement.controller';
import { LeadController } from 'src/modules/lead/lead.controller';
import { TrialController } from 'src/modules/lead/trial.controller';
import { AuditController } from 'src/modules/audit/audit.controller';
import { ReconciliationController } from 'src/modules/reconciliation/reconciliation.controller';
import { PrivacyController } from 'src/modules/privacy/privacy.controller';
import { ConsentController } from 'src/modules/privacy/consent.controller';
import { ErrorReportController } from 'src/modules/error-report/error-report.controller';
import { PushController } from 'src/modules/push/push.controller';
import { UserController } from 'src/modules/user/user.controller';

/**
 * Every HTTP surface the application exposes, in one place.
 *
 * There used to be two copies of this list — one in `authorization.spec.ts`, one in
 * `scripts/authorization-table.ts` — and they had already drifted apart inside a single pull
 * request: the script knew about `HealthController` and the test did not. So the generated
 * authorization table listed two endpoints as public that no test had ever checked, while both the
 * table's own preamble and the epic claimed every row was covered "by construction".
 *
 * One list now, and `authorization.spec.ts` separately asserts that it matches the controller files
 * actually on disk — so adding a controller without adding it here fails the suite rather than
 * quietly opting the whole file out of the authorization matrix.
 */
export const CONTROLLERS = [
    AuthController,
    ProfileController,
    ChildController,
    EnrollmentController,
    GroupController,
    LocationController,
    RoomController,
    ClassSessionController,
    AttendanceController,
    InvoiceController,
    SmartBillClientController,
    PublicInvoiceController,
    PaymentController,
    DiscountController,
    HealthController,
    SystemStatusController,
    ProjectController,
    AgentController,
    MailTemplateController,
    DeliveryLogController,
    UnsubscribeController,
    OverviewController,
    ReportsController,
    AnnouncementController,
    LeadController,
    TrialController,
    AuditController,
    PrivacyController,
    ConsentController,
    ReconciliationController,
    ErrorReportController,
    PushController,
    UserController,
];
