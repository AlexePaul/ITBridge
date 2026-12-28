import { addDays, parseIsoDate, toIsoDate } from 'src/modules/class-session/class-session.dates';

/**
 * When a family is late, and how late — E16/S7.
 *
 * **Seven days from the day the invoice was issued**, the term in the enrolment contract (3.6). `Invoice` has no `dueDate` column and does
 * not get one here: the school issues every invoice for a month after counting the sessions that
 * month held, so the issue date is the day a family learns what they owe, and a term measured from
 * it is the same promise to everybody. A stored per-invoice date would be a field nobody varies,
 * free to drift from the practice it was meant to record.
 *
 * If the school ever wants a different term — or a fixed day of the month — this is the line to
 * change, and the day it becomes per-invoice is the day the column earns its place.
 */
export const PAYMENT_TERM_DAYS = 7;

/**
 * What is left to pay on an invoice, given what arrived against it — the one subtraction. The
 * arrears list and every invoice the API hands out, the invoice page's "de plătit" among them, read it
 * from here, so no two screens can disagree about one invoice. Rounded to the ban: `350 - 100.1`
 * is not a figure anybody owes.
 *
 * Less than a leu left after a payment is nothing left: 262 lei sent for 262,50 is a paid invoice, not
 * a reminder about fifty bani.
 */
export function outstandingOf(amount: number, paid: number): number {
    const rest = Math.max(0, Math.round((amount - paid) * 100) / 100);
    return paid > 0 && rest < ROUNDING_LEI ? 0 : rest;
}

/** How far apart a payment and what is owed may be and still be the same sum. */
export const ROUNDING_LEI = 1;

/**
 * Whether what is left of an invoice is already on its way — E16/S6.
 *
 * A transfer the office saw on a provisional statement is recorded as `initiated`: announced, not
 * received. It settles nothing, so the invoice stays on the arrears list with the transfer beside
 * it. But once it covers the rest, the reminders say nothing: the family has paid and the school
 * has recorded that it knows, and "your invoice is overdue" to them is the complaint E16/S8 names —
 * a reminder to a family who paid yesterday. A transfer that never arrives is marked failed, and
 * the reminders pick up where they would have been. Compared in bani, and less
 * than a leu short is the whole: the rest `outstandingOf` would forgive.
 */
export function restIsAnnounced(outstanding: number, announced: number): boolean {
    return announced > 0 && outstandingOf(outstanding, announced) === 0;
}

/** The last day a family can pay without being late. Inclusive. */
export function dueDateFor(dateIssued: Date | string): Date {
    return addDays(typeof dateIssued === 'string' ? parseIsoDate(dateIssued.slice(0, 10)) : dateIssued, PAYMENT_TERM_DAYS);
}

/** Days past the term, or 0 while still inside it. Counted in whole calendar days. */
export function daysOverdue(dateIssued: Date | string, today: Date): number {
    const due = dueDateFor(dateIssued);
    const dueKey = toIsoDate(due);
    const todayKey = toIsoDate(today);
    if (todayKey <= dueKey) return 0;

    // Through UTC on purpose, and only here: both ends are already normalised to a calendar day, so
    // the subtraction counts days rather than hours, and the DST hour cannot round it wrong.
    const asUtc = (key: string) => Date.parse(`${key}T00:00:00Z`);
    return Math.round((asUtc(todayKey) - asUtc(dueKey)) / 86_400_000);
}

/**
 * How old a debt is, in the words an admin would use.
 *
 * Buckets rather than a raw number, because the action differs by band and a list of days does not
 * say which: a week late is a reminder, two months late is a conversation. The thresholds are
 * deliberately coarse — nobody treats 34 days differently from 36.
 */
export type ArrearsBucket = 'due_soon' | 'overdue' | 'over_30' | 'over_60';

export function bucketFor(days: number, dueInDays: number): ArrearsBucket {
    if (days > 60) return 'over_60';
    if (days > 30) return 'over_30';
    if (days > 0) return 'overdue';
    void dueInDays;
    return 'due_soon';
}

/** Days until the term runs out; negative once it has. */
export function daysUntilDue(dateIssued: Date | string, today: Date): number {
    const due = toIsoDate(dueDateFor(dateIssued));
    const now = toIsoDate(today);
    const asUtc = (key: string) => Date.parse(`${key}T00:00:00Z`);
    return Math.round((asUtc(due) - asUtc(now)) / 86_400_000);
}
