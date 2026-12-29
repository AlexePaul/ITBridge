<template>
  <AdminPage title="Grupă nouă" back-to="/admin/groups">
    <!-- Form Card -->
    <UCard class="hover:shadow-lg transition-shadow">
      <UForm
        :schema="schema"
        :state="state"
        class="space-y-6"
        @submit="handleSubmit"
        @error="showFirstError"
      >
        <!-- Name -->
        <UFormField name="name">
          <template #label>Numele grupei<span class="text-error">*</span></template>
          <UInput v-model="state.name" placeholder="Scratch Începători" icon="i-lucide-tag" />
        </UFormField>

        <UFormField name="teacherId">
          <template #label>Profesorul<span class="text-error">*</span></template>
          <AdminTeacherSelect
            v-model="state.teacherId"
            :people="people"
            placeholder="Alege profesorul"
          />
        </UFormField>

        <!-- Room -->
        <UFormField name="roomId">
          <template #label>Sala<span class="text-error">*</span></template>
          <USelect v-model="state.roomId" :items="roomOptions" class="w-full" />
        </UFormField>

        <!-- Weekday -->
        <UFormField name="weekday">
          <template #label>Ziua săptămânii<span class="text-error">*</span></template>
          <USelect v-model="state.weekday" :items="dayOptions" class="w-full" />
        </UFormField>

        <!-- Time Range -->
        <div class="grid grid-cols-2 gap-6">
          <UFormField name="startTime">
            <template #label>Ora de început<span class="text-error">*</span></template>
            <UInput type="time" v-model="state.startTime" icon="i-lucide-clock" />
          </UFormField>
          <UFormField name="endTime">
            <template #label>Ora de sfârșit<span class="text-error">*</span></template>
            <UInput type="time" v-model="state.endTime" icon="i-lucide-clock" />
          </UFormField>
        </div>

        <!-- Capacity -->
        <UFormField name="capacity" help="Nu poate depăși numărul de locuri din sală.">
          <template #label>Număr maxim de copii<span class="text-error">*</span></template>
          <UInput type="number" v-model.number="state.capacity" icon="i-lucide-users-round" />
        </UFormField>

        <!-- Age Range -->
        <div class="grid grid-cols-2 gap-6">
          <UFormField name="minAge">
            <template #label>Vârsta minimă<span class="text-error">*</span></template>
            <UInput type="number" v-model.number="state.minAge" icon="i-lucide-users" />
          </UFormField>
          <UFormField name="maxAge">
            <template #label>Vârsta maximă<span class="text-error">*</span></template>
            <UInput type="number" v-model.number="state.maxAge" icon="i-lucide-users" />
          </UFormField>
        </div>

        <AdminFormActions
          submit-label="Salvează grupa"
          cancel-to="/admin/groups"
          :loading="saving"
        />
      </UForm>
    </UCard>
  </AdminPage>
</template>

<script setup lang="ts">
import { mainLocationId, roomItems } from "~/composables/useMainLocation";
import { WEEKDAYS_IN_ORDER, WEEKDAY_LABELS } from "~/types/group.types";
import { apiErrorMessage } from "~/composables/useApiError";
import { classEnd } from "~/composables/useClassSessionSchedule";
import * as z from "zod";
import type { FormSubmitEvent } from "@nuxt/ui";
import { showFirstError } from "~/composables/useFormErrors";
import { useNotifications } from "~/composables/useNotifications";
import { useGroupsApi } from "~/composables/api/useGroupsApi";
import { useLocationsApi } from "~/composables/api/useLocationsApi";
import { useClassSessionsApi } from "~/composables/api/useClassSessionsApi";
import { useRoomsApi } from "~/composables/api/useRoomsApi";
import { useUsersApi } from "~/composables/api/useUsersApi";
import type { User } from "~/types/user.types";
import { useLocationStore } from "~/stores/locationStore";

definePageMeta({
  layout: "dashboard" as any,
  middleware: "admin-check" as any,
  title: "Grupă nouă",
  locationScoped: true,
});

const { success, error } = useNotifications();

// Built from the shared enum, so the list cannot drift from what the API accepts. The two
// hand-written copies this replaces both stopped at Saturday, so a Sunday group could not be
// created from the UI at all.
/**
 * The weekdays, shaped for `USelect` — E18/S5b.
 *
 * The native `<select>` these replace carried `border-gray-300` in eight admin screens: a fixed
 * grey that does not follow the theme, so it stayed light in dark mode. `v-model.number` went with
 * it — `USelect` hands back the item's own value, which is already the ISO day number.
 */
const dayOptions = WEEKDAYS_IN_ORDER.map((id) => ({ value: id, label: WEEKDAY_LABELS[id] }));
const groupsApi = useGroupsApi();
const saving = ref(false);
const usersApi = useUsersApi();
const people = ref<User[]>([]);

const locationStore = useLocationStore();
const locationsApi = useLocationsApi();
const roomsApi = useRoomsApi();
const classSessionsApi = useClassSessionsApi();

const schema = z.object({
  name: z.string().min(1, "Numele grupei este obligatoriu").max(120),
  roomId: z.number({ error: "Sala este obligatorie" }).min(1, "Sala este obligatorie"),
  teacherId: z.number({ error: "Alege cine ține grupa" }),
  weekday: z.number().min(1, "Ziua săptămânii este obligatorie"),
  startTime: z.string().min(1, "Scrie ora de început"),
  endTime: z.string().min(1, "Scrie ora de sfârșit"),
  capacity: z.number({ error: "Scrie câți copii încap" }).min(1, "Scrie câți copii încap"),
  minAge: z.number({ error: "Scrie vârsta minimă" }).min(1, "Scrie vârsta minimă"),
  maxAge: z.number({ error: "Scrie vârsta maximă" }).min(1, "Scrie vârsta maximă"),
});

type Schema = z.output<typeof schema>;

const state = reactive<Partial<Schema>>({
  name: "",
  roomId: undefined,
  teacherId: undefined,
  weekday: 1,
  startTime: "",
  endTime: "",
  capacity: undefined,
  minAge: undefined,
  maxAge: undefined,
});

// Every open room, each labelled with its address: a group is created *somewhere*, and "Sala 1"
// alone does not say where — both locations have one. Closed rooms are left out because the API
// refuses them (`ROOM_INACTIVE`), so offering one would only produce a form that fails on submit.
const main = ref<number | null>(null);
const roomOptions = computed(() => roomItems(locationStore.usableRooms, main.value));

onMounted(async () => {
  try {
    const [groups, accounts] = await Promise.all([
      groupsApi.fetchGroups(),
      usersApi.fetchUsers(),
      ...(locationStore.rooms.length === 0
        ? [locationsApi.fetchLocations(), roomsApi.fetchRooms()]
        : []),
    ]);
    main.value = mainLocationId(groups);
    people.value = accounts;
    // Nothing to choose while there is one account.
    if (accounts.length === 1) state.teacherId = accounts[0]!.id;
  } catch (err: unknown) {
    error(apiErrorMessage(err, "Nu am putut încărca sălile și profesorii."));
  }
  // The location in the header, if somebody picked one; otherwise the school's main one.
  const preferred =
    (locationStore.isShowingAll
      ? undefined
      : locationStore.roomsInSelection.find((room) => locationStore.isUsable(room))) ??
    locationStore.usableRooms.find((room) => room.id === roomOptions.value[0]?.value);
  if (preferred) {
    state.roomId = preferred.id;
    state.capacity = preferred.capacity;
  }
});

// The API refuses a group larger than its room, so follow the room rather than let the admin
// submit a number that is going to be rejected.
watch(
  () => state.roomId,
  (roomId) => {
    const room = locationStore.rooms.find((item) => item.id === roomId);
    if (room && (state.capacity === undefined || state.capacity > room.capacity)) {
      state.capacity = room.capacity;
    }
  }
);

// A class is an hour and a half; the end follows the start until somebody types another one.
let filledEnd = "";
watch(
  () => state.startTime,
  (start) => {
    if (!start || (state.endTime && state.endTime !== filledEnd)) return;
    filledEnd = classEnd(start);
    state.endTime = filledEnd;
  }
);

async function handleSubmit(event: FormSubmitEvent<Schema>) {
  // Without this the button stays live while the request is in flight, and a slow network buys
  // the school a second group with the same name — the exact failure `AdminFormActions` was
  // built around.
  saving.value = true;
  try {
    const payload = {
      name: event.data.name,
      roomId: event.data.roomId,
      teacherId: event.data.teacherId,
      weekday: event.data.weekday,
      startTime: event.data.startTime,
      endTime: event.data.endTime,
      capacity: event.data.capacity,
      minAge: event.data.minAge,
      maxAge: event.data.maxAge,
    };

    const group = await groupsApi.createGroup(payload);
    try {
      // Its classes, now: the nightly run would write them tomorrow, and a group with no classes
      // cannot have its register taken today.
      await classSessionsApi.generateSessions({ groupId: group.id });
      success("Grupa a fost salvată.", "Orarul ei e scris pe următoarele 8 săptămâni.");
    } catch {
      success("Grupa a fost salvată.", "Orarul ei se scrie la noapte.");
    }
    await navigateTo("/admin/groups");
  } catch (err: unknown) {
    error(apiErrorMessage(err, "Nu am putut salva grupa."));
  } finally {
    saving.value = false;
  }
}
</script>
