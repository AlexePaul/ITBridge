import { describe, expect, it } from "vitest";
import { addDaysToKey } from "../app/composables/useAbsenceOffice";
import { TIMETABLE_DAYS, timetableStart } from "../app/composables/useTimetableWeeks";

describe("timetable weeks", () => {
  it("opens on the Monday of the two-week block", () => {
    expect(timetableStart("2026-12-21")).toBe("2026-12-21");
    expect(timetableStart("2026-12-31")).toBe("2026-12-21");
    expect(timetableStart("2027-01-03")).toBe("2026-12-21");
    expect(timetableStart("2027-01-04")).toBe("2027-01-04");
    expect(timetableStart("2027-01-17")).toBe("2027-01-04");
    expect(timetableStart("2027-01-18")).toBe("2027-01-18");
  });

  it("ends on a Sunday and steps to the next block, across both clock changes", () => {
    let start = timetableStart("2026-10-01");
    for (let i = 0; i < 30; i++) {
      expect(new Date(`${start}T12:00:00Z`).getUTCDay()).toBe(1);
      const end = addDaysToKey(start, TIMETABLE_DAYS - 1);
      expect(new Date(`${end}T12:00:00Z`).getUTCDay()).toBe(0);
      expect(timetableStart(end)).toBe(start);
      start = addDaysToKey(start, TIMETABLE_DAYS);
      expect(timetableStart(start)).toBe(start);
    }
  });
});
