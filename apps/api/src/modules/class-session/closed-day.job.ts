import { Injectable, Logger } from '@nestjs/common';
import { Cron } from '@nestjs/schedule';
import { countOf } from 'src/common/romanian-count';
import { schoolDay, SCHOOL_TIME_ZONE } from 'src/common/school-clock';
import { officeAddress } from 'src/modules/mail/office-address';
import { OutboxService } from 'src/modules/mail/outbox.service';
import { romanianDayAndDate } from 'src/modules/mail/romanian-date';
import { PushService } from 'src/modules/push/push.service';
import { addDays, parseIsoDate, toIsoDate } from './class-session.dates';
import { ClosedClass, NonTeachingPeriodService } from './non-teaching-period.service';
import { DAILY_AT_TEN } from './unmarked-attendance.job';

/** One notice per closed day: a second pass on the same morning is refused by the database. */
export const DEDUPE_PREFIX = 'closed-day:';

/**
 * „Mâine nu se ține ora": the classes tomorrow's closed day takes, told to the office at ten the
 * morning before.
 *
 * A closed day says nothing to anybody, on purpose — a holiday is not news to the families — so the
 * office had to remember by itself which groups it hits. The day before leaves time to write to the
 * parents or to put the class on another day of the same week, which is where a tap leads.
 */
@Injectable()
export class ClosedDayJob {
    private readonly logger = new Logger('ClosedDay');
    private readonly recipient = officeAddress();

    constructor(
        private readonly periods: NonTeachingPeriodService,
        private readonly outbox: OutboxService,
        private readonly push: PushService,
    ) {}

    @Cron(DAILY_AT_TEN, { name: 'closed-day-notice', timeZone: SCHOOL_TIME_ZONE, disabled: process.env.NODE_ENV === 'test' })
    async runScheduled(): Promise<void> {
        try {
            await this.noticeFor(dayAfter(new Date()));
        } catch (error: unknown) {
            this.logger.error(`The closed-day notice failed: ${error instanceof Error ? error.message : String(error)}`);
        }
    }

    /** Tells the office about one closed day, once. Returns how many classes it told of. */
    async noticeFor(day: string): Promise<number> {
        const classes = await this.periods.classesClosedOn(day);
        if (classes.length === 0) return 0;

        const { title, body, bodyText } = composeClosedDayNotice(day, classes);
        const message = await this.outbox.queue({ to: this.recipient, subject: title, bodyText, dedupeKey: `${DEDUPE_PREFIX}${day}` });
        if (message === null) return 0;

        await this.push.notifyAdmins({
            title,
            body,
            url: `/admin/orar?zi=${day}&grupa=${classes[0].groupId}`,
            tag: `closed-day:${day}`,
        });
        this.logger.log(`Told the office about ${classes.length} class(es) not held on ${day}.`);
        return classes.length;
    }
}

/** Tomorrow, on the school's calendar. */
export function dayAfter(now: Date): string {
    return toIsoDate(addDays(parseIsoDate(schoolDay(now)), 1));
}

/** What the phone shows and what the mail says. Romanian: the office reads it. */
export function composeClosedDayNotice(day: string, classes: ClosedClass[]): { title: string; body: string; bodyText: string } {
    const when = romanianDayAndDate(day);
    const why = [...new Set(classes.map((one) => one.period))].join(', ');
    const [first] = classes;
    const title = classes.length === 1 ? `${first.groupName}: mâine nu se ține ora` : `Mâine nu se țin ${countOf(classes.length, 'oră', 'ore')}`;
    const list = classes.length === 1 ? first.startTime : classes.map((one) => `${one.groupName} ${one.startTime}`).join(', ');

    return {
        title,
        body: `${why} (${when}): ${list}. Părinții nu sunt anunțați automat. Apasă dacă vrei ${classes.length === 1 ? 's-o muți' : 'să le muți'}.`,
        bodyText: [
            `Mâine, ${when}, e zi închisă în calendar (${why}), deci nu se ține:`,
            '',
            ...classes.map((one) => `- ${one.groupName}, ${one.startTime}`),
            '',
            'Părinții nu sunt anunțați automat. Dacă vrei ca ora să se țină în altă zi din aceeași',
            'săptămână, o muți din Orar, iar părinții află de acolo.',
        ].join('\n'),
    };
}
