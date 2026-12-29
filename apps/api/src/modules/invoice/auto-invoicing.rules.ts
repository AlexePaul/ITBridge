import { addDays, parseIsoDate, toIsoDate } from 'src/modules/class-session/class-session.dates';
import { monthIsTaught, teachingMonthRange } from './billing-period.rules';

/** How far back an outstanding month is still looked for: a family typed in late, not last year's. */
export const LOOK_BACK_MONTHS = 3;

/**
 * The first month the platform bills. The school issued December 2026 and everything before it by
 * hand in SmartBill, so an earlier month here would be a second invoice for the same classes.
 */
export const FIRST_PLATFORM_MONTH = '2027-01';

export function previousMonth(month: string): string {
    const [year, number] = month.split('-').map(Number);
    return number === 1 ? `${year - 1}-12` : `${year}-${String(number - 1).padStart(2, '0')}`;
}

export function nextMonth(month: string): string {
    const [year, number] = month.split('-').map(Number);
    return number === 12 ? `${year + 1}-01` : `${year}-${String(number + 1).padStart(2, '0')}`;
}

/** The month a test invoice sits on: billed by hand already, so it never takes a real invoice's place. */
export const TEST_INVOICE_MONTH = previousMonth(FIRST_PLATFORM_MONTH);

/** Never earlier than the first month the platform bills. */
export function notBeforePlatform(month: string): string {
    return month < FIRST_PLATFORM_MONTH ? FIRST_PLATFORM_MONTH : month;
}

/** The newest month whose last class is behind `today`. */
export function lastTaughtMonth(today: string): string {
    let month = today.slice(0, 7);
    while (!monthIsTaught(month, today)) month = previousMonth(month);
    return month;
}

/** The taught months the automation may issue on `today`, oldest first, never one from before it was on or before the platform billed. */
export function monthsToCheck(today: string, since: string): string[] {
    const months: string[] = [];
    const first = notBeforePlatform(since);
    let month = lastTaughtMonth(today);
    while (month >= first && months.length < LOOK_BACK_MONTHS) {
        months.unshift(month);
        month = previousMonth(month);
    }
    return months;
}

/** The earliest morning a month's invoices can leave: announced the day after its last week, issued the next. */
export function earliestIssueDay(month: string): string {
    return toIsoDate(addDays(parseIsoDate(teachingMonthRange(month).to), 2));
}

/**
 * What the automation does with a month this morning.
 *
 * - `hold`: a class has no register, so its hour would silently be missing from every invoice of
 *   the group. An invoice cannot be corrected after it left, so the month waits for a person. Or
 *   the month still holds the rehearsal's drafts, whose families would silently get nothing.
 * - `announce`: nothing is missing and the office has not been told yet. It gets a day to look.
 * - `issue`: the office was told on an earlier day.
 */
export function stepFor(input: {
    month: string;
    unmarked: number;
    drafts: number;
    previewMonth: string | null;
    previewDay: string | null;
    today: string;
}): 'hold' | 'announce' | 'issue' {
    if (input.unmarked > 0 || input.drafts > 0) return 'hold';
    const announced = input.previewMonth === input.month && input.previewDay !== null && input.previewDay < input.today;
    return announced ? 'issue' : 'announce';
}
