import { Module } from '@nestjs/common';
import { JwtModule } from '@nestjs/jwt';
import { EntitiesModule } from 'src/entities/entities.module';
import { AuthGuard } from 'src/guards/auth.guard';
import { RolesGuard } from 'src/guards/role.guard';
import { MailModule } from 'src/modules/mail/mail.module';
import { ClassSessionController } from './class-session.controller';
import { ClassSessionService } from './class-session.service';
import { NonTeachingPeriodService } from './non-teaching-period.service';
import { UnmarkedAttendanceJob } from './unmarked-attendance.job';
import { ClosedDayJob } from './closed-day.job';
import { LateRegisterJob } from './late-register.job';
import { TimetableHorizonJob } from './timetable-horizon.job';
import { ClassSessionNotifier } from './class-session-notifier';
import { ClassAnnouncementService } from './class-announcement.service';
import { RescheduleService } from './reschedule.service';
import { AttendanceModule } from 'src/modules/attendance/attendance.module';
import { EnrollmentModule } from 'src/modules/enrollment/enrollment.module';
import { PushModule } from 'src/modules/push/push.module';

@Module({
    // `MailModule` for the two reminders' `OutboxService` — the daily report and the fifteen-minute
    // alert. The dependency points this way round deliberately: the timetable knows it has
    // something to say, and the mail module stays a channel that knows nothing about class
    // sessions.
    // `AttendanceModule` for `MakeUpCreditService`: cancelling a class can give the hour back, and
    // the credit ledger has one writer. The dependency points this way and cannot point back —
    // attendance reaches sessions through their repository, not through this module.
    // `EnrollmentModule` because a class moved into a smaller room has to fit the children coming to it.
    imports: [EntitiesModule, JwtModule.register({}), MailModule, AttendanceModule, EnrollmentModule, PushModule],
    controllers: [ClassSessionController],
    // `RescheduleService` is the one act E12/S9 adds — recovering a class that cannot be held —
    // kept out of `ClassSessionService` because it starts from a class that may not be a row.
    providers: [
        ClassSessionService,
        NonTeachingPeriodService,
        ClassSessionNotifier,
        RescheduleService,
        ClassAnnouncementService,
        UnmarkedAttendanceJob,
        LateRegisterJob,
        ClosedDayJob,
        TimetableHorizonJob,
        AuthGuard,
        RolesGuard,
    ],
    // Exported because both attendance reminders ask this service the question rather than
    // writing their own query. One definition of "unmarked", and it is this one.
    // `NonTeachingPeriodService` is exported alongside it because the calendar is the timetable's,
    // not a thing of its own: whoever generates sessions has to know which days are closed.
    exports: [ClassSessionService, NonTeachingPeriodService],
})
export class ClassSessionModule {}
