<template>
  <UCard
    :class="['relative transition-colors hover:bg-muted', !group.isActive && 'bg-muted']"
    :ui="{ body: 'space-y-1' }"
  >
    <div class="flex items-start justify-between gap-2">
      <!-- The whole card opens the group; „Editează" sits above that link. -->
      <NuxtLink
        :to="to ?? `/admin/groups/${group.id}/children`"
        class="min-w-0 truncate text-lg font-semibold after:absolute after:inset-0"
      >
        {{ group.name }}
      </NuxtLink>
      <UButton
        v-if="!to && (group.teacher || group.isActive)"
        :to="`/admin/groups/${group.id}/edit`"
        icon="i-lucide-pencil"
        color="neutral"
        variant="ghost"
        class="relative z-10 -my-2 -me-2 min-h-11 min-w-11 justify-center"
        :aria-label="`Editează grupa ${group.name}`"
      />
    </div>
    <p>
      <template v-if="showWeekday">{{ getWeekdayName(group.weekday) }}, </template
      >{{ formatTime(group.startTime) }}–{{ formatTime(group.endTime) }}
    </p>
    <p v-if="!to" class="truncate text-sm" :class="group.teacher ? '' : 'text-warning'">
      {{ group.teacher ? accountName(group.teacher) : "Fără profesor" }}
    </p>
    <!-- Seats. D7: a trial sits in the room, so the number has one owner and this is not it. -->
    <AdminSeats
      v-if="occupancy"
      :taken="occupancy.taken"
      :capacity="occupancy.capacity"
      class="pt-2"
    />
    <p class="text-sm text-muted">
      <template v-if="occupancy">
        {{ occupancy.taken }} din {{ countOf(occupancy.capacity, "loc", "locuri") }}
        <span v-if="occupancy.free === 0" class="font-medium text-default">plină</span>
        <template v-if="occupancy.waiting > 0"> · {{ occupancy.waiting }} pe listă</template>
      </template>
      <template v-else>{{ countOf(group.room.computers, "loc", "locuri") }}</template>
    </p>
    <div v-if="locationNote || !group.isActive" class="flex gap-2 pt-1">
      <UBadge v-if="locationNote" color="neutral" variant="subtle">
        {{ locationNote }}
      </UBadge>
      <UBadge v-if="!group.isActive" color="warning" variant="soft">Inactivă</UBadge>
    </div>
  </UCard>
</template>

<script setup lang="ts">
import { countOf } from "~/composables/useRomanianCount";
import { accountName } from "~/composables/useTeachers";
import { formatTime, getWeekdayName } from "~/composables/useUtils";
import type { Group } from "~/types/group.types";

/**
 * One group, as a card — E18/S5.
 *
 * **The seat count is given to it, never computed here**, which is the move E18/S5b asks for by
 * name: "GroupCard trebuie mutat pe occupancyOf — D7". It used to filter `childrenStore` by group
 * id and count the result.
 *
 * That count was not wrong today, and the honest reason to remove it is not that it lied. It is
 * that it was **a second answer to a question one service owns**: `EnrollmentService.occupancyOf`
 * defines seats taken as enrolments in force, active plus trials (D7). The card's version agreed
 * only because `Child.group` happens to be written for trials too, in the same transaction as the
 * enrolment — a coupling that is real, invisible from here, and nobody's job to preserve.
 *
 * Two things were wrong regardless. The number was a filter over whatever the browser had loaded,
 * so a `fetchChildren()` that failed or came back partial rendered a smaller count with no error
 * anywhere. And it could not know about the waiting list at all, which is half of what "is this
 * group full" means to the person asking.
 *
 * With no `occupancy` prop the card names the room's seats and says nothing about how full it is —
 * deliberately: a seat count nobody can source is worse than none, because it gets believed.
 */
defineProps<{
  group: Group;
  /** Seats as the enrolment service counts them: `taken` is active plus trials, per D7. */
  occupancy?: { taken: number; free: number; capacity: number; waiting: number };
  /** The address, passed only when it is not the school's main one. */
  locationNote?: string;
  /** Where the card leads, when it is not the group's own page; a card that leads elsewhere does not edit. */
  to?: string;
  showWeekday?: boolean;
}>();
</script>
