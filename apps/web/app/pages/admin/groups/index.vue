<template>
  <AdminPage title="Grupe" width="xl">
    <template #actions>
      <UButton icon="i-lucide-plus" class="min-h-11" to="/admin/groups/new"> Grupă nouă </UButton>
    </template>

    <AdminError v-if="loadError" :message="loadError" @retry="load" />

    <AdminLoading v-else-if="loading" />

    <template v-else>
      <AdminEmpty
        v-if="visibleGroups.length === 0"
        title="Nicio grupă încă."
        description="Apasă „Grupă nouă”. Orarul ei se scrie singur."
        icon="i-lucide-calendar"
      />

      <!-- Only the days with something on them: seven headings for four busy days is scrolling. -->
      <section v-for="day in busyDays" :key="day.id" class="space-y-3">
        <h2 class="text-lg font-semibold">{{ day.label }}</h2>
        <div class="grid grid-cols-1 gap-3 md:grid-cols-2 lg:grid-cols-3">
          <GroupCard
            v-for="group in groupsByDay(day.id)"
            :key="group.id"
            :group="group"
            :occupancy="occupancyByGroup.get(group.id)"
            :location-note="noteFor(group)"
          />
        </div>
      </section>

      <AdminAdvanced hint="Orarul se scrie singur în fiecare noapte">
        <div class="flex flex-wrap items-center gap-4">
          <p class="min-w-48 flex-1 text-sm text-muted">
            Scrie acum următoarele 8 săptămâni de ore pentru grupele active. Orele care există deja
            rămân cum sunt.
          </p>
          <UButton
            variant="soft"
            class="min-h-11"
            :loading="isGeneratingSchedule"
            @click="handleGenerateSchedule"
          >
            Scrie orarul acum
          </UButton>
        </div>
      </AdminAdvanced>
    </template>
  </AdminPage>
</template>
<script setup lang="ts">
import { WEEKDAYS_IN_ORDER, WEEKDAY_LABELS } from "~/types/group.types";
import { useClassSessionsApi } from "~/composables/api/useClassSessionsApi";
import { useGroupsApi } from "~/composables/api/useGroupsApi";
import { useReportsApi } from "~/composables/api/useReportsApi";
import { apiErrorMessage } from "~/composables/useApiError";
import { generatedScheduleMessage } from "~/composables/useClassSessionSchedule";
import { useNotifications } from "~/composables/useNotifications";
import { byMainLocation, mainLocationId } from "~/composables/useMainLocation";
import { useLocationStore } from "~/stores/locationStore";
import type { Group } from "~/types/group.types";

definePageMeta({
  layout: "dashboard" as any,
  middleware: "admin-check" as any,
  title: "Grupe",
  locationScoped: true,
});

// The third hand-written copy of this list, and the last one. It stopped at Saturday, so a Sunday
// group — which the API and both group forms accept — rendered in no section at all.
const days = WEEKDAYS_IN_ORDER.map((id) => ({ id, label: WEEKDAY_LABELS[id] }));
const groupsApi = useGroupsApi();
const reportsApi = useReportsApi();

const groups: Ref<Group[]> = ref([]);
const loading = ref(true);
const loadError = ref<string | null>(null);
/**
 * Seats per group, keyed by id — E18/S5, and the reason this fetch exists.
 *
 * The cards used to derive the figure in the browser, from the children store. `occupancyOf` owns
 * it (D7: active plus trials), `GET /reports/occupancy` carries it, and asking gains the waiting
 * list, which no client-side count can see. See `GroupCard` for why the old number agreed anyway.
 * If the call fails the cards fall back to naming the capacity and saying nothing about how full
 * they are — the honest shape of "I could not ask".
 */
const occupancyByGroup = ref(
  new Map<number, { taken: number; free: number; capacity: number; waiting: number }>()
);
const locationStore = useLocationStore();
const classSessionsApi = useClassSessionsApi();
const { success, error } = useNotifications();
const isGeneratingSchedule = ref(false);

/**
 * The list, and the failure it used to have no answer for.
 *
 * `fetchGroups` and `fetchChildren` were awaited straight in `onMounted` with no `catch`, so a
 * failed request was an unhandled rejection at mount — which does not break this screen, it takes
 * the whole app to Nuxt's error page. The occupancy call below already had its own `catch` and
 * keeps it: cards without a fill are a worse list, not a broken one.
 */
const load = async () => {
  loading.value = true;
  loadError.value = null;
  try {
    groups.value = await groupsApi.fetchGroups();
  } catch (err: unknown) {
    loadError.value = apiErrorMessage(err, "Nu am putut încărca grupele.");
    return;
  } finally {
    loading.value = false;
  }
  try {
    const report = await reportsApi.fetchOccupancyReport();
    occupancyByGroup.value = new Map(
      report.groups.map((group) => [
        group.groupId,
        { taken: group.taken, free: group.free, capacity: group.capacity, waiting: group.waiting },
      ])
    );
  } catch {
    // Cards then show the capacity without a fill. See the note on `occupancyByGroup`.
  }
};

onMounted(load);

// The header says which location is being shown; this list has to agree with it, or the count and
// the schedule below describe a different school than the one the admin selected.
const visibleGroups = computed(() =>
  groups.value.filter((group) => locationStore.matchesSelection(group.room?.location.id ?? null))
);

/** The main location's groups first, within each day. */
const groupsByDay = (dayId: number) =>
  byMainLocation(groups.value).filter(
    (group) => group.weekday === dayId && visibleGroups.value.includes(group)
  );

const busyDays = computed(() => days.filter((day) => groupsByDay(day.id).length > 0));

/** The address is said only where it is the other one: the main one goes without saying. */
const noteFor = (group: Group) =>
  group.room && group.room.location.id !== mainLocationId(groups.value)
    ? group.room.location.name
    : undefined;

/**
 * Eight weeks of timetable for every active group, with the API's own defaults: no `groupId`, no
 * `from`, no `weeks`.
 *
 * Deliberately not narrowed to the selected location, and the copy above says so. Filtering it
 * would make the button quietly leave half the school without a timetable, and the operation is
 * idempotent anyway, so there is nothing to be gained by doing less of it.
 */
const handleGenerateSchedule = async () => {
  isGeneratingSchedule.value = true;
  try {
    const result = await classSessionsApi.generateSessions();
    success(generatedScheduleMessage(result));
  } catch (err: unknown) {
    error(apiErrorMessage(err, "Nu am putut genera orarul."));
  } finally {
    isGeneratingSchedule.value = false;
  }
};
</script>
