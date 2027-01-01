import { countOf } from "~/composables/useRomanianCount";
import { formatTime, getWeekdayName } from "~/composables/useUtils";
import type { Group } from "~/types/group.types";
import type { Room } from "~/types/room.types";

/**
 * The school teaches at two addresses, and one of them holds nearly everything. The main one is
 * the one with the most active groups — read from the timetable, not a setting somebody has to
 * keep true. It goes first in every list and is what a form proposes; the other one is named where
 * it appears, and that is all it asks of anybody.
 */
export function mainLocationId(groups: Group[]): number | null {
  const counts = new Map<number, number>();
  for (const group of groups) {
    const id = group.room?.location.id;
    if (group.isActive && id) counts.set(id, (counts.get(id) ?? 0) + 1);
  }
  const [first] = [...counts].sort((a, b) => b[1] - a[1] || a[0] - b[0]);
  return first?.[0] ?? null;
}

/** Main location first, then the day and the hour. */
export function byMainLocation(groups: Group[]): Group[] {
  const main = mainLocationId(groups);
  const rank = (group: Group) => (group.room?.location.id === main ? 0 : 1);
  return [...groups].sort(
    (a, b) =>
      rank(a) - rank(b) ||
      a.weekday - b.weekday ||
      a.startTime.localeCompare(b.startTime) ||
      a.name.localeCompare(b.name, "ro")
  );
}

/** Active groups for a picker: „Scratch · Joi 16:00", with the address only when it is the other one. */
export function groupItems(groups: Group[]): { value: number; label: string }[] {
  const main = mainLocationId(groups);
  return byMainLocation(groups.filter((group) => group.isActive)).map((group) => {
    const when = `${getWeekdayName(group.weekday)} ${formatTime(group.startTime)}`;
    const elsewhere = group.room && group.room.location.id !== main;
    return {
      value: group.id,
      label: `${group.name} · ${when}${elsewhere ? ` · ${group.room.location.name}` : ""}`,
    };
  });
}

/** Rooms for a picker, the main location's first. */
export function roomItems(rooms: readonly Room[], main: number | null) {
  const rank = (room: Room) => (room.location.id === main ? 0 : 1);
  return [...rooms]
    .sort((a, b) => rank(a) - rank(b) || a.id - b.id)
    .map((room) => ({
      value: room.id,
      label: `${room.location.name} · ${room.name} (${countOf(room.computers, "calculator", "calculatoare")})`,
    }));
}
