import { Module } from '@nestjs/common';
import { InvoiceController } from './invoice.controller';
import { InvoiceService } from './invoice.service';
import { PublicInvoiceController } from './public-invoice.controller';
import { PublicInvoiceService } from './public-invoice.service';
import { TypeOrmModule } from '@nestjs/typeorm';
import { Invoice } from 'src/entities/invoice.entity';
import { Payment } from 'src/entities/payment.entity';
import { Profile } from 'src/entities/profile.entity';
import { RolesGuard } from 'src/guards/role.guard';
import { AuthGuard } from 'src/guards/auth.guard';
import { JwtModule } from '@nestjs/jwt/dist/jwt.module';
import { PdfService } from './pdf.service';
import { Discount } from 'src/entities/discount.entity';
import { ArrearsService } from './arrears.service';
import { MailModule } from 'src/modules/mail/mail.module';
import { Enrollment } from 'src/entities/enrollment.entity';
import { StorageModule } from 'src/modules/storage/storage.module';
import { ClassSession } from 'src/entities/class-session.entity';
import { Attendance } from 'src/entities/attendance.entity';
import { BillableSessionsService } from './billable-sessions.service';
import { Child } from 'src/entities/child.entity';
import { FamilyMonthAmount } from 'src/entities/family-month-amount.entity';
import { SessionCountOverride } from 'src/entities/session-count-override.entity';
import { AuditModule } from 'src/modules/audit/audit.module';
import { SmartBillModule } from 'src/modules/smartbill/smartbill.module';
import { FiscalIssuingService } from './fiscal-issuing.service';
import { FiscalIssuingJob } from './fiscal-issuing.job';
import { FiscalDivergenceService } from './fiscal-divergence.service';
import { FiscalDivergenceJob } from './fiscal-divergence.job';
import { PaymentModule } from 'src/modules/payment/payment.module';
import { InvoiceAnnouncementService } from './invoice-announcement.service';
import { PushModule } from 'src/modules/push/push.module';
import { BillingSettings } from 'src/entities/billing-settings.entity';
import { AutoInvoicingService } from './auto-invoicing.service';
import { SmartBillClientController } from './smartbill-client.controller';
import { SmartBillClientJob } from './smartbill-client.job';
import { SmartBillClientService } from './smartbill-client.service';
import { AutoInvoicingJob } from './auto-invoicing.job';

@Module({
    // `Enrollment` because the amount counts children *actively enrolled*, not children on file:
    // a trial is free (E11/S4) and a child in no group is not attending.
    //
    // `StorageModule` because `S3Service` is no longer only about invoices — E14 stores children's
    // project files through the same client.
    //
    // `ClassSession` and `Attendance` because since E15/S9 the amount is counted from the month's
    // registers, not typed: `BillableSessionsService` is the one query that reads them.
    //
    // `SessionCountOverride` (and `Child`, to resolve one) because the count can be overruled per
    // child and month, as a recorded decision — the one number that still enters by hand.
    imports: [
        TypeOrmModule.forFeature([
            Invoice,
            Payment,
            Profile,
            Discount,
            Enrollment,
            ClassSession,
            Attendance,
            Child,
            SessionCountOverride,
            FamilyMonthAmount,
            BillingSettings,
        ]),
        JwtModule.register({}),
        StorageModule,
        MailModule,
        // E07/S3: an invoice's amount, date and status, and the one hand-typed session count, are
        // written down with whoever changed them — inside the transaction that changed them.
        AuditModule,
        // E16/S2: the fiscal document is SmartBill's. Issued afterwards, off the request, by the
        // fiscal queue — see `FiscalIssuingService`.
        SmartBillModule,
        // An edit of the amount re-derives the status from the payments, through the one door that
        // derives it (`PaymentService.recomputeInvoiceStatus`) rather than a second copy of the sum.
        PaymentModule,
        // The office's phones hear what the automation is about to do, and what holds it.
        PushModule,
    ],
    controllers: [InvoiceController, SmartBillClientController, PublicInvoiceController],
    providers: [
        InvoiceService,
        PublicInvoiceService,
        BillableSessionsService,
        PdfService,
        ArrearsService,
        FiscalIssuingService,
        FiscalIssuingJob,
        // E16/S8: SmartBill's side of every issued invoice, read a day apart, against the platform's.
        FiscalDivergenceService,
        FiscalDivergenceJob,
        // Terms §11.2: the family hears when a month's invoice is there — at issue, or when the fiscal
        // number arrives in `live`.
        InvoiceAnnouncementService,
        SmartBillClientService,
        SmartBillClientJob,
        AutoInvoicingService,
        AutoInvoicingJob,
        AuthGuard,
        RolesGuard,
    ],
    // The overview screen asks the arrears question rather than re-deriving it — one definition.
    exports: [ArrearsService],
})
export class InvoiceModule {}
