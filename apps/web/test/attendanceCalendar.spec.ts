import { describe, expect, it } from "vitest";
import { toDateKey, todayKey } from "~/composables/useAttendanceCalendar";

describe("toDateKey", () => {
  it("pads month and day, so the keys compare as dates", () => {
    expect(toDateKey({ year: 2026, month: 3, day: 7 })).toBe("2026-03-07");
    expect(toDateKey({ year: 2, month: 3, day: 7 })).toBe("0002-03-07");
  });

  it("builds the same key a session carries, with no Date and no timezone in between", () => {
    expect(toDateKey({ year: 2026, month: 8, day: 17 })).toBe("2026-08-17");
  });

  it("reads today from local components, not from a UTC round-trip", () => {
    // 00:30 local on 1 March is still 28 February in UTC anywhere west of Greenwich; a
    // `toISOString().slice(0, 10)` here would slide the whole calendar back a day.
    const localMidnightish = new Date(2026, 2, 1, 0, 30);
    expect(todayKey(localMidnightish)).toBe("2026-03-01");
  });
});
