import { describe, expect, it } from "vitest";
import { firstWindows } from "~/composables/useRescheduleWindows";
import type { RescheduleWindow } from "~/types/class-session.types";

const at = (date: string, startTime: string) => ({ date, startTime }) as RescheduleWindow;

describe("the free hours offered first", () => {
  const week = [
    at("2027-01-11", "16:00:00"),
    at("2027-01-11", "18:00:00"),
    at("2027-01-12", "16:00:00"),
    at("2027-01-12", "18:00:00"),
    at("2027-01-13", "18:00:00"),
  ];

  it("starts from the class's own hour on another day, and keeps the days in order", () => {
    expect(firstWindows(week, "18:00", 4)).toEqual([week[0], week[1], week[3], week[4]]);
  });

  it("offers what there is when the week has few", () => {
    expect(firstWindows(week.slice(0, 2), undefined)).toEqual(week.slice(0, 2));
  });
});
