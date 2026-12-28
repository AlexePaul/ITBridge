import { FIRST_PLATFORM_MONTH } from './auto-invoicing.rules';

/**
 * "Now", for the questions in billing that turn on the calendar: has the month been taught, and has
 * the day on an invoice or a payment happened yet?
 *
 * A function the integration suites can replace, rather than `new Date()` inline, because they issue
 * October 2026 from registers they wrote themselves — a month that, by the machine's clock, has not
 * happened yet. `createTestApp` moves this clock past every month the suites use; the rule itself
 * is a pure function with its own spec.
 */
let current: () => Date = () => new Date();

export const issuingNow = (): Date => current();

export function setIssuingClock(clock: () => Date): void {
    current = clock;
}

/**
 * Whether the platform bills the month at all: everything before `FIRST_PLATFORM_MONTH` was issued
 * by hand in SmartBill. Movable like the clock above, for the suites that bill October 2026.
 */
let firstMonth = FIRST_PLATFORM_MONTH;

export const firstPlatformMonth = (): string => firstMonth;

export const predatesPlatform = (month: string): boolean => month < firstMonth;

export function setFirstPlatformMonth(month: string): void {
    firstMonth = month;
}
