import { dayKey } from "./useUtils";

/** A calendar day, as `@internationalized/date` hands it over. */
export interface CalendarDayParts {
  year: number;
  month: number;
  day: number;
}

/**
 * `YYYY-MM-DD` from local calendar components, never `toISOString().slice(0, 10)`.
 *
 * `ClassSession.date` is a bare date with no timezone, and UTC midnight is the previous day for
 * everyone west of Greenwich - so a UTC round-trip slides a Monday class onto Sunday. Comparing
 * these strings avoids `Date` entirely: they sort and compare lexicographically as dates.
 */
export function toDateKey({ year, month, day }: CalendarDayParts): string {
  // Four digits for the year too: `UInputDate` publishes a value on every keystroke, so a year being
  // retyped passes through 2, 20 and 202 on its way to 2026, and `"2-03-16"` is not a key anything
  // can read back — the field went blank on the first digit (E18/S5b, `AdminDateField`).
  const y = String(year).padStart(4, "0");
  return `${y}-${String(month).padStart(2, "0")}-${String(day).padStart(2, "0")}`;
}

/**
 * Today as a day key, in the browser's own timezone — which, for the people who use these screens,
 * is the school's.
 *
 * Delegates rather than repeating the formatting: `dayKey` is the one answer to "what day is this
 * instant on", and the trap it exists to avoid has already produced the wrong day on four screens.
 */
export function todayKey(now: Date = new Date()): string {
  return dayKey(now);
}
