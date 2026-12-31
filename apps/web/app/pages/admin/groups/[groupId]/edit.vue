<template>
  <AdminPage title="Editează grupa" back-to="/admin/groups">
    <!-- Form Card -->
    <UCard v-if="group">
      <UForm :schema="schema" :state="state" class="space-y-6" @submit="handleSubmit">
        <!-- Name -->
        <UFormField name="name">
          <template #label>Numele grupei<span class="text-error">*</span></template>
          <UInput v-model="state.name" placeholder="Scratch Începători" class="w-full" />
        </UFormField>

        <UFormField name="teacherId">
          <template #label>Profesorul</template>
          <AdminTeacherSelect v-model="state.teacherId" :people="people" nobody="Fără profesor" />
        </UFormField>

        <!-- Room -->
        <UFormField name="roomId" help="Locația rezultă din sală.">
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
            <UInput type="time" v-model="state.startTime" class="w-full" />
          </UFormField>
          <UFormField name="endTime">
            <template #label>Ora de sfârșit<span class="text-error">*</span></template>
            <UInput type="time" v-model="state.endTime" class="w-full" />
          </UFormField>
        </div>

        <!-- Capacity -->
        <UFormField name="capacity" help="Nu poate depăși numărul de locuri din sală.">
          <template #label>Număr maxim de copii<span class="text-error">*</span></template>
          <UInput type="number" v-model.number="state.capacity" class="w-full" />
        </UFormField>

        <!-- Age Range -->
        <div class="grid grid-cols-2 gap-6">
          <UFormField name="minAge">
            <template #label>Vârsta minimă<span class="text-error">*</span></template>
            <UInput type="number" v-model="state.minAge" class="w-full" />
          </UFormField>
          <UFormField name="maxAge">
            <template #label>Vârsta maximă<span class="text-error">*</span></template>
            <UInput type="number" v-model="state.maxAge" class="w-full" />
          </UFormField>
        </div>

        <!-- Active Status -->
        <UFormField name="isActive">
          <template #label>Grupa e activă<span class="text-error">*</span></template>
          <USelect v-model="state.isActive" :items="ACTIVE_ITEMS" class="w-full" />
        </UFormField>

        <AdminFormActions submit-label="Salvează" cancel-to="/admin/groups" :loading="saving" />
      </UForm>
    </UCard>

    <AdminLoading v-else />
  </AdminPage>
</template>

<script setup lang="ts">
import { useFamilyMailStore } from "~/stores/familyMailStore";
import { countOf } from "~/composables/useRomanianCount";
import { WEEKDAYS_IN_ORDER, WEEKDAY_LABELS } from "~/types/group.types";
import { apiErrorMessage } from "~/composables/useApiError";
import * as z from "zod";
import type { FormSubmitEvent } from "@nuxt/ui";
import { useNotifications } from "~/composables/useNotifications";
import { useGroupsStore } from "~/stores/groupsStore";
import type { Group } from "~/types/group.types";
import { useGroupsApi } from "~/composables/api/useGroupsApi";
import { useLocationsApi } from "~/composables/api/useLocationsApi";
import { useRoomsApi } from "~/composables/api/useRoomsApi";
import { useUsersApi } from "~/composables/api/useUsersApi";
import type { User } from "~/types/user.types";
import { useLocationStore } from "~/stores/locationStore";
import { formatTime } from "~/composables/useUtils";

definePageMeta({
  layout: "dashboard" as any,
  middleware: "admin-check" as any,
  title: "Editează grupa",
});

const familyMail = useFamilyMailStore();

const route = useRoute();
const { success, error } = useNotifications();
const groupsStore = useGroupsStore();
const groupsApi = useGroupsApi();
const saving = ref(false);
const usersApi = useUsersApi();
const people = ref<User[]>([]);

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

/** Same shape for the group's own on/off switch. */
const ACTIVE_ITEMS = [
  { value: true, label: "Activ" },
  { value: false, label: "Inactiv" },
];

const group: Ref<Group | null> = ref(null);

const locationStore = useLocationStore();
const locationsApi = useLocationsApi();
const roomsApi = useRoomsApi();

const schema = z.object({
  name: z.string().min(1, "Numele grupei este obligatoriu").max(120),
  roomId: z.number({ error: "Sala este obligatorie" }).min(1, "Sala este obligatorie"),
  teacherId: z.number().nullable().optional(),
  weekday: z.number().min(1, "Ziua săptămânii este obligatorie"),
  startTime: z.string().min(1, "Ora de început este obligatorie"),
  endTime: z.string().min(1, "Ora de sfârșit este obligatorie"),
  capacity: z.number().min(1, "Numărul maxim de copii este obligatoriu"),
  minAge: z.number().min(1, "Vârsta minimă este obligatorie"),
  maxAge: z.number().min(1, "Vârsta maximă este obligatorie"),
  isActive: z.boolean(),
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
  isActive: true,
});

/**
 * The open rooms, plus whichever one this group is already in.
 *
 * A room that closed after the group was scheduled into it must stay in the list: dropping it
 * would leave the select showing nothing, and saving would then move the group somewhere nobody
 * asked for. The API allows the same thing — it only refuses a *move into* a closed room.
 */
const roomOptions = computed(() => {
  const current = group.value?.room;
  const rooms = locationStore.usableRooms.filter((room) => room.id !== current?.id);
  return [...(current ? [current] : []), ...rooms].map((room) => ({
    value: room.id,
    label: `${room.location.name} · ${room.name} (${countOf(room.capacity, "loc", "locuri")})${
      locationStore.isUsable(room) ? "" : " — inactivă"
    }`,
  }));
});

onMounted(async () => {
  const groupId = route.params.groupId as string;

  // Asked for on every visit: the installed app stays open for days, and a form filled from an old
  // list saves the old values over what changed since — or offers a room deleted from the laptop.
  try {
    await groupsApi.fetchGroups();
  } catch (err: unknown) {
    // Not the old copy instead: saving it would undo what changed since.
    error(apiErrorMessage(err, "Eroare la încărcarea grupului"));
    await navigateTo("/admin/groups");
    return;
  }
  try {
    const [accounts] = await Promise.all([
      usersApi.fetchUsers(),
      locationsApi.fetchLocations(),
      roomsApi.fetchRooms(),
    ]);
    people.value = accounts;
  } catch (err: unknown) {
    error(apiErrorMessage(err, "Nu am putut încărca sălile și profesorii."));
  }

  group.value = groupsStore.getGroupById(groupId) || null;

  if (group.value) {
    state.name = group.value.name;
    state.roomId = group.value.room?.id;
    state.teacherId = group.value.teacher?.id ?? null;
    state.weekday = group.value.weekday;
    state.startTime = formatTime(group.value.startTime);
    state.endTime = formatTime(group.value.endTime);
    state.capacity = Number(group.value.capacity);
    state.minAge = Number(group.value.minAge);
    state.maxAge = Number(group.value.maxAge);
    state.isActive = group.value.isActive ?? true;
  } else {
    error("Grupul nu a fost găsit");
    navigateTo("/admin/groups");
  }
});

async function handleSubmit(event: FormSubmitEvent<Schema>) {
  // See `groups/new.vue`: the button stayed live while the request was in flight, so a slow
  // network bought two saves of the same edit.
  saving.value = true;
  try {
    const payload = {
      name: event.data.name,
      roomId: Number(event.data.roomId),
      teacherId: event.data.teacherId,
      weekday: Number(event.data.weekday),
      startTime: event.data.startTime,
      endTime: event.data.endTime,
      capacity: Number(event.data.capacity),
      minAge: Number(event.data.minAge),
      maxAge: Number(event.data.maxAge),
      isActive: event.data.isActive,
    };

    const before = group.value;
    // The coming classes follow the group, so its families have a new hour to hear about.
    const timetableMoved =
      payload.isActive &&
      before !== null &&
      (payload.weekday !== before.weekday ||
        payload.roomId !== before.room?.id ||
        payload.startTime !== formatTime(before.startTime) ||
        payload.endTime !== formatTime(before.endTime));
    await groupsApi.updateGroup(route.params.groupId as string, payload);
    success(
      "Grupa a fost salvată",
      !timetableMoved
        ? undefined
        : familyMail.emailed
          ? "Părinții primesc un email cu noul program."
          : "Părinții nu primesc email: scrie-le noul program pe WhatsApp."
    );
    await navigateTo("/admin/groups");
  } catch (err: unknown) {
    error(apiErrorMessage(err, "Eroare la actualizarea grupului"));
  } finally {
    saving.value = false;
  }
}
</script>
