import { toDateKey } from "./useAttendanceCalendar";

/** The timetable shows two whole weeks: long enough to hold next week's problem, short enough to read. */
export const TIMETABLE_DAYS = 14;

const DAY_MS = 86_400_000;
/** A Monday the blocks are counted from, so the same two weeks always sit together. */
const FIRST_MONDAY = Date.UTC(2027, 0, 4);

/** Read and written in UTC only: whole days, with no clock change that could add or drop one. */
const toUtc = (key: string) => {
  const [year, month, day] = key.split("-").map(Number);
  return Date.UTC(year!, month! - 1, day!);
};
const fromUtc = (time: number) => {
  const date = new Date(time);
  return toDateKey({
    year: date.getUTCFullYear(),
    month: date.getUTCMonth() + 1,
    day: date.getUTCDate(),
  });
};

export const addDaysToDay = (key: string, days: number): string =>
  fromUtc(toUtc(key) + days * DAY_MS);

/** The Monday that opens the two-week block a day falls in: 21 Dec – 3 Jan, 4 – 17 Jan, and so on. */
export const timetableStart = (key: string): string => {
  const blocks = Math.floor((toUtc(key) - FIRST_MONDAY) / (TIMETABLE_DAYS * DAY_MS));
  return fromUtc(FIRST_MONDAY + blocks * TIMETABLE_DAYS * DAY_MS);
};
