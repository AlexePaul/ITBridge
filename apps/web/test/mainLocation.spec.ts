import { describe, expect, it } from "vitest";
import {
  byMainLocation,
  groupItems,
  mainLocationId,
  roomItems,
} from "~/composables/useMainLocation";
import type { Group } from "~/types/group.types";
import type { Room } from "~/types/room.types";

const MAIN = { id: 2, name: "Drumul Taberei" };
const OTHER = { id: 1, name: "Militari" };
const group = (id: number, location: typeof MAIN, over: Partial<Group> = {}) =>
  ({
    id,
    name: `Grupa ${id}`,
    weekday: 1,
    startTime: "16:00:00",
    isActive: true,
    room: { id: location.id, location },
    ...over,
  }) as unknown as Group;

const groups = [group(1, OTHER), group(2, MAIN, { weekday: 4 }), group(3, MAIN)];

describe("the main location", () => {
  it("is the one with the most active groups", () => {
    expect(mainLocationId(groups)).toBe(MAIN.id);
    expect(mainLocationId([])).toBeNull();
    const closed = [
      group(1, OTHER),
      group(2, MAIN, { isActive: false }),
      group(3, MAIN, { isActive: false }),
    ];
    expect(mainLocationId(closed)).toBe(OTHER.id);
  });

  it("goes first, by day, and only the other one is named", () => {
    expect(byMainLocation(groups).map((row) => row.id)).toEqual([3, 2, 1]);
    expect(groupItems(groups).map((item) => item.label)).toEqual([
      "Grupa 3 · Luni 16:00",
      "Grupa 2 · Joi 16:00",
      "Grupa 1 · Luni 16:00 · Militari",
    ]);
  });

  it("puts its rooms first too", () => {
    const rooms = [
      { id: 1, name: "Sala 1", computers: 8, location: OTHER },
      { id: 2, name: "Sala 1", computers: 10, location: MAIN },
    ] as unknown as Room[];
    expect(roomItems(rooms, MAIN.id).map((item) => item.value)).toEqual([2, 1]);
  });
});
