<template>
  <AdminPage
    title="Orarul"
    subtitle="Apasă pe o oră ca să o muți, să o ia altcineva sau să spui că nu se ține."
  >
    <div class="flex flex-wrap items-center gap-3">
      <div class="flex items-center gap-1">
        <UButton
          color="neutral"
          variant="outline"
          icon="i-lucide-chevron-left"
          class="min-h-11 min-w-11 justify-center"
          aria-label="Cele două săptămâni dinainte"
          @click="shift(-1)"
        />
        <p class="min-w-40 text-center font-medium">{{ rangeText }}</p>
        <UButton
          color="neutral"
          variant="outline"
          icon="i-lucide-chevron-right"
          class="min-h-11 min-w-11 justify-center"
          aria-label="Următoarele două săptămâni"
          @click="shift(1)"
        />
      </div>
      <USelect
        v-model="groupId"
        :items="groupItems"
        class="min-h-11 w-full sm:w-64"
        aria-label="Grupa"
      />
    </div>

    <AdminLoading v-if="loading" />
    <AdminError v-else-if="loadError" :message="loadError" @retry="load" />

    <AdminEmpty
      v-else-if="sessions.length === 0"
      icon="i-lucide-calendar-off"
      title="Nicio oră în intervalul ales"
      description="Orarul se scrie singur pe opt săptămâni înainte și sare peste vacanțe."
    />

    <div v-else class="space-y-6">
      <section v-for="day in days" :key="day.date" class="space-y-2">
        <h2 class="font-semibold first-letter:uppercase">{{ dayLabel(day.date) }}</h2>
        <ul class="divide-y divide-default overflow-hidden rounded-lg border border-default">
          <li v-for="session in day.sessions" :key="session.id">
            <button
              type="button"
              class="flex min-h-16 w-full items-center gap-4 px-4 py-3 text-left transition-colors hover:bg-elevated"
              @click="openSheet(session)"
            >
              <span
                class="text-lg font-semibold tabular-nums"
                :class="session.status === SessionStatus.CANCELLED && 'text-muted line-through'"
                >{{ session.startTime.slice(0, 5) }}</span
              >
              <span class="min-w-0 flex-1">
                <span class="block truncate font-medium">{{ session.group.name }}</span>
                <span class="block truncate text-sm text-muted">{{ placeOf(session) }}</span>
                <span v-if="teacherLine(session)" class="block truncate text-sm">{{
                  teacherLine(session)
                }}</span>
              </span>
              <UBadge
                v-if="session.status === SessionStatus.CANCELLED"
                color="error"
                variant="subtle"
                >Nu se ține</UBadge
              >
              <UBadge v-else-if="session.isVacation" color="info" variant="subtle">Vacanță</UBadge>
              <UBadge v-else-if="session.hasAttendance" color="success" variant="subtle"
                >Făcută</UBadge
              >
              <UIcon name="i-lucide-chevron-right" class="size-5 shrink-0 text-muted" />
            </button>
          </li>
        </ul>
      </section>
    </div>

    <!-- A class the calendar closed was never written, so there is no row to press (E12/S9). -->
    <p v-if="!loading && !loadError" class="text-sm text-muted">
      O oră a picat într-o zi liberă și nu e în listă?
      <UButton variant="link" class="px-1" @click="startRecover(null)">Pune-o în altă zi</UButton>
    </p>

    <!-- Everything that can be done to one class, in one place. -->
    <UModal v-model:open="sheetOpen" :title="target?.group.name" :description="targetText">
      <template #body>
        <div v-if="target" class="grid gap-2">
          <p v-if="target.notes" class="whitespace-pre-line text-sm text-muted">
            {{ target.notes }}
          </p>
          <template v-if="target.status === SessionStatus.CANCELLED">
            <UButton
              icon="i-lucide-rotate-ccw"
              class="min-h-12"
              @click="fromSheet(() => askReinstate(target!))"
            >
              Se ține totuși
            </UButton>
            <UButton
              color="neutral"
              variant="outline"
              icon="i-lucide-move-right"
              class="min-h-12"
              @click="fromSheet(() => startRecover(target))"
            >
              Mută ora în altă zi
            </UButton>
          </template>
          <template v-else>
            <UButton
              v-if="target.date <= todayKey()"
              :to="registerLink(target.id, target.date)"
              icon="i-lucide-clipboard-check"
              class="min-h-12"
            >
              {{ target.hasAttendance ? "Vezi prezența" : "Fă prezența" }}
            </UButton>
            <UFormField v-if="people.length > 0" label="Cine ține ora" class="py-1">
              <AdminTeacherSelect
                :model-value="teacherOf(target)?.id ?? null"
                :people="people"
                :nobody="target.group.teacher ? undefined : 'Fără profesor'"
                :disabled="teacherSaving"
                @update:model-value="setTeacher"
              />
              <template #help>
                Doar ora asta.
                <ULink :to="`/admin/groups/${target.group.id}/edit`" class="text-primary underline"
                  >Schimbă profesorul grupei</ULink
                >
              </template>
            </UFormField>
            <template v-if="!target.hasAttendance">
              <UButton
                color="neutral"
                variant="outline"
                icon="i-lucide-move-right"
                class="min-h-12"
                @click="fromSheet(() => startRecover(target))"
              >
                Mută ora
              </UButton>
              <UButton
                color="error"
                variant="outline"
                icon="i-lucide-calendar-x"
                class="min-h-12"
                @click="fromSheet(() => startCancel(target!))"
              >
                Nu se ține
              </UButton>
            </template>
            <USwitch
              :model-value="target.isVacation"
              :loading="vacationSavingId === target.id"
              :disabled="vacationSavingId === target.id"
              label="Oră de vacanță"
              description="Plătește doar cine vine."
              class="pt-3"
              @update:model-value="toggleVacation(target)"
            />
          </template>
          <UButton
            v-if="wasAnnounced(target)"
            :to="`/admin/orar/anunta/${target.id}`"
            color="neutral"
            variant="outline"
            icon="i-lucide-message-circle"
            class="min-h-12"
          >
            Anunță pe WhatsApp
          </UButton>
        </div>
      </template>
    </UModal>

    <!-- Cancelling -->
    <AdminConfirmModal
      v-model:open="cancelling"
      title="Ora nu se ține?"
      confirm-label="Anulează ora"
      danger
      :loading="saving"
      @confirm="confirmCancel"
    >
      <template #body>
        <div v-if="target" class="space-y-4">
          <p class="text-sm text-muted">
            {{ target.group.name }} · {{ formatDateKey(target.date) }},
            {{ target.startTime.slice(0, 5) }}
          </p>

          <UFormField
            label="Motivul"
            name="reason"
            required
            help="Ajunge la părinți, așa cum îl scrii."
          >
            <UInput v-model="reason" placeholder="Profesorul este bolnav" class="w-full" />
          </UFormField>

          <p class="text-sm text-muted">O oră anulată nu se facturează.</p>
        </div>
      </template>
    </AdminConfirmModal>

    <!-- Moving -->
    <AdminConfirmModal
      v-model:open="moving"
      title="Altă zi, oră sau sală"
      confirm-label="Mută"
      :loading="saving"
      @confirm="confirmMove"
    >
      <template #body>
        <div v-if="target" class="space-y-4">
          <p class="text-sm text-muted">
            Acum: {{ formatDateKey(target.date) }}, {{ target.startTime.slice(0, 5) }}–{{
              target.endTime.slice(0, 5)
            }}, {{ target.room.name }}
          </p>

          <div class="grid grid-cols-1 sm:grid-cols-3 gap-3">
            <UFormField label="Ziua" name="date">
              <UInput v-model="moveDate" type="date" class="w-full" />
            </UFormField>
            <UFormField label="De la" name="startTime">
              <UInput v-model="moveStart" type="time" class="w-full" />
            </UFormField>
            <UFormField label="Până la" name="endTime">
              <UInput v-model="moveEnd" type="time" class="w-full" />
            </UFormField>
          </div>

          <UFormField label="Sala" name="roomId">
            <USelect v-model="moveRoomId" :items="roomItems" class="w-full" />
          </UFormField>

          <UFormField
            label="Motivul"
            name="reason"
            required
            help="Ajunge la părinți, așa cum îl scrii."
          >
            <UInput v-model="reason" placeholder="Sala este ocupată" class="w-full" />
          </UFormField>
        </div>
      </template>
    </AdminConfirmModal>

    <!-- Reinstating -->
    <AdminConfirmModal
      v-model:open="reinstating"
      title="Pune ora la loc"
      confirm-label="Pune la loc"
      :loading="saving"
      @confirm="confirmReinstate"
    >
      <template #body>
        <p v-if="target" class="text-sm">
          {{ target.group.name }} · {{ formatDateKey(target.date) }},
          {{ target.startTime.slice(0, 5) }}. Familiile grupei primesc un email că ora se ține.
        </p>
      </template>
    </AdminConfirmModal>

    <!-- Recovering a class that cannot be held — E12/S9 -->
    <AdminConfirmModal
      v-model:open="recovering"
      title="Mută ora"
      confirm-label="Mută"
      :loading="saving"
      @confirm="confirmRecover"
    >
      <template #body>
        <div class="space-y-4">
          <div v-if="!recoverFromRow" class="grid grid-cols-1 sm:grid-cols-2 gap-3">
            <UFormField label="Grupa" name="recoverGroupId">
              <USelect v-model="recoverGroupId" :items="recoverGroupItems" class="w-full" />
            </UFormField>
            <UFormField label="Ziua în care nu se poate ține" name="recoverDate">
              <AdminDateField v-model="recoverDate" />
            </UFormField>
          </div>
          <p v-else class="text-sm font-medium">
            {{ recoverGroupName }} · {{ formatDateKey(recoverDate ?? "") }}
          </p>

          <AdminLoading v-if="windowsLoading" />
          <p v-else-if="windowsError" class="text-sm text-error">{{ windowsError }}</p>
          <template v-else-if="windowsResult">
            <p
              v-if="windowsResult.blocked || !recoverFromRow"
              class="text-sm"
              :class="windowsResult.blocked ? 'text-error' : 'text-muted'"
            >
              {{ rescheduleStateSentence(windowsResult) }}
            </p>

            <template v-if="!windowsResult.blocked">
              <p v-if="windowsByDay.length === 0" class="text-sm text-muted">
                {{ NO_WINDOWS_SENTENCE }}
              </p>
              <div v-else class="space-y-3 max-h-72 overflow-y-auto pr-1">
                <p class="text-xs text-muted">Când e liberă sala, în aceeași săptămână:</p>
                <div v-for="day in windowsByDay" :key="day.date">
                  <p class="text-sm font-medium mb-1 first-letter:uppercase">{{ day.label }}</p>
                  <div class="flex flex-wrap gap-2">
                    <UButton
                      v-for="window in day.windows"
                      :key="windowKey(window)"
                      class="min-h-11"
                      :variant="selectedWindowKey === windowKey(window) ? 'solid' : 'outline'"
                      :color="selectedWindowKey === windowKey(window) ? 'primary' : 'neutral'"
                      @click="selectedWindowKey = windowKey(window)"
                    >
                      {{ windowLabel(window) }}
                    </UButton>
                  </div>
                </div>
                <UButton
                  v-if="shownWindows.length < allWindows.length"
                  variant="link"
                  class="min-h-11 px-0"
                  @click="showAllWindows = true"
                >
                  Mai multe ore libere
                </UButton>
              </div>
            </template>
          </template>

          <UFormField
            label="Motivul"
            name="reason"
            required
            help="Ajunge la părinți, așa cum îl scrii."
          >
            <UInput v-model="reason" placeholder="Zi liberă" class="w-full" />
          </UFormField>

          <!-- Another week, another hour, another address: typed by hand. -->
          <UButton
            v-if="target && target.status !== SessionStatus.CANCELLED"
            variant="link"
            class="px-0"
            @click="moveByHand"
          >
            Altă săptămână sau altă oră
          </UButton>
        </div>
      </template>
    </AdminConfirmModal>
  </AdminPage>
</template>

<script setup lang="ts">
import { apiErrorMessage } from "~/composables/useApiError";
import { useClassSessionsApi } from "~/composables/api/useClassSessionsApi";
import { useGroupsApi } from "~/composables/api/useGroupsApi";
import { useRoomsApi } from "~/composables/api/useRoomsApi";
import { useUsersApi } from "~/composables/api/useUsersApi";
import { accountName, teacherLine, teacherOf } from "~/composables/useTeachers";
import { registerLink } from "~/composables/useToday";
import { useNotifications } from "~/composables/useNotifications";
import { formatDateKey } from "~/composables/useAdminFormat";
import { todayKey } from "~/composables/useAttendanceCalendar";
import {
  NO_WINDOWS_SENTENCE,
  dayLabel,
  groupWindowsByDay,
  rescheduleStateSentence,
  firstWindows,
  windowKey,
  windowLabel,
} from "~/composables/useRescheduleWindows";
import type { ClassSessionWithAttendance, RescheduleWindows } from "~/types/class-session.types";
import { SessionStatus } from "~/types/class-session.types";
import type { Group } from "~/types/group.types";
import type { Room } from "~/types/room.types";
import type { User } from "~/types/user.types";

/**
 * The timetable, two weeks at a time, by day — E12/S5, S8 and S9.
 *
 * A row opens one sheet with everything that can be done to that class. „Mută ora" offers the free
 * hours of the same week, which is where the class belongs (its week decides the month it is billed
 * in, E15/S9); another week or hour is typed by hand. A class with a register happened, so it is
 * neither moved nor called off. Moving and calling off write to the group's families.
 */
definePageMeta({
  layout: "dashboard" as any,
  middleware: "admin-check" as any,
  title: "Orarul",
});

const sessionsApi = useClassSessionsApi();
const groupsApi = useGroupsApi();
const roomsApi = useRoomsApi();
const usersApi = useUsersApi();
const { error, success } = useNotifications();

/** Two weeks at a time: long enough to hold next week's problem, short enough to read. */
const HORIZON_DAYS = 14;
const addDays = (key: string, days: number) => {
  const [year, month, day] = key.split("-").map(Number);
  const shifted = new Date(year!, month! - 1, day! + days);
  return todayKey(shifted);
};

const loading = ref(true);
const loadError = ref("");
const sessions = ref<ClassSessionWithAttendance[]>([]);
const groups = ref<Group[]>([]);
const rooms = ref<Room[]>([]);
const people = ref<User[]>([]);

/**
 * `?zi=…&muta=<ora>`, from the register: that week, with the move already open. `?zi=…&grupa=<id>`,
 * from the notification about a closed day: the same, for a class that may have no row.
 */
const query = useRoute().query;
const askedDay = typeof query.zi === "string" && /^\d{4}-\d{2}-\d{2}$/.test(query.zi);
const dateFrom = ref(askedDay ? String(query.zi) : todayKey());
const dateTo = computed(() => addDays(dateFrom.value, HORIZON_DAYS - 1));
const rangeText = computed(() => {
  const short = (key: string) =>
    new Date(`${key}T12:00:00`).toLocaleDateString("ro-RO", { day: "numeric", month: "short" });
  return `${short(dateFrom.value)} – ${short(dateTo.value)}`;
});
const shift = (direction: 1 | -1) => {
  dateFrom.value = addDays(dateFrom.value, direction * HORIZON_DAYS);
};
const groupId = ref<number | "all">("all");

const groupItems = computed(() => [
  { value: "all" as const, label: "Toate grupele" },
  ...groups.value.map((group) => ({ value: group.id, label: group.name })),
]);

const roomItems = computed(() =>
  rooms.value.map((room) => ({
    value: room.id,
    label: room.location ? `${room.name} — ${room.location.name}` : room.name,
  }))
);

const days = computed(() => {
  const byDay = new Map<string, ClassSessionWithAttendance[]>();
  for (const session of [...sessions.value].sort((a, b) =>
    `${a.date}T${a.startTime}`.localeCompare(`${b.date}T${b.startTime}`)
  ))
    byDay.set(session.date, [...(byDay.get(session.date) ?? []), session]);
  return [...byDay.entries()].map(([date, rows]) => ({ date, sessions: rows }));
});

const placeOf = (session: ClassSessionWithAttendance) =>
  [session.room.location?.name, session.room.name].filter(Boolean).join(" · ");

/** The newest question wins: two quick presses on an arrow must not leave the first one's answer. */
let asked = 0;
const load = async () => {
  const request = ++asked;
  loading.value = true;
  loadError.value = "";
  try {
    const fetched = await sessionsApi.fetchSessions({
      dateFrom: dateFrom.value,
      dateTo: dateTo.value,
      groupId: groupId.value === "all" ? undefined : groupId.value,
    });
    if (request !== asked) return;
    sessions.value = fetched;
  } catch (err: unknown) {
    if (request === asked) loadError.value = apiErrorMessage(err, "Nu am putut încărca orarul.");
  } finally {
    if (request === asked) loading.value = false;
  }
};
watch([dateFrom, groupId], load);

// The three dialogs share one target and one reason field: only one can be open at a time, and
// carrying a separate copy per dialog is how a screen ends up sending last week's reason.
const target = ref<ClassSessionWithAttendance | null>(null);
const reason = ref("");

/** Ready to send as they are, so a class is cancelled in one press; the office rewrites them at will. */
const CANCEL_REASON = "Ora nu s-a putut ține";
const MOVE_REASON = "Schimbare de orar";

/** Called off, moved or put back on: the notes keep one line for each. */
const wasAnnounced = (session: ClassSessionWithAttendance) =>
  session.status === SessionStatus.CANCELLED ||
  /^(Mutată|Recuperată|Reactivată)/m.test(session.notes ?? "");

/** After every change: the group's parents, each with the message written. */
const tell = async (sessionId: number, done: string) => {
  success(done);
  await navigateTo(`/admin/orar/anunta/${sessionId}`);
};
const saving = ref(false);

const sheetOpen = ref(false);
const targetText = computed(() =>
  target.value
    ? `${dayLabel(target.value.date)}, ${target.value.startTime.slice(0, 5)}–${target.value.endTime.slice(0, 5)}, ${placeOf(target.value)}`
    : ""
);
const openSheet = (session: ClassSessionWithAttendance) => {
  target.value = session;
  sheetOpen.value = true;
};
/** One window at a time: the sheet closes before the action's own opens. */
const fromSheet = (next: () => void) => {
  sheetOpen.value = false;
  next();
};
const moveByHand = () => {
  const session = target.value;
  if (!session) return;
  recovering.value = false;
  startMove(session);
};

const cancelling = ref(false);

const moving = ref(false);
const moveDate = ref("");
const moveStart = ref("");
const moveEnd = ref("");
const moveRoomId = ref<number | undefined>(undefined);

const reinstating = ref(false);

const vacationSavingId = ref<number | null>(null);

/**
 * The vacation tick — E12/S8. No dialog: it is one fact, reversible until the month is invoiced,
 * and the server refuses it after that with a sentence the screen shows as it is.
 */
const toggleVacation = async (session: ClassSessionWithAttendance) => {
  vacationSavingId.value = session.id;
  try {
    const updated = await sessionsApi.setVacation(session.id, !session.isVacation);
    session.isVacation = updated.isVacation;
  } catch (err: unknown) {
    error("Nu am putut schimba bifa de vacanță", apiErrorMessage(err));
  } finally {
    vacationSavingId.value = null;
  }
};

const teacherSaving = ref(false);
/** This class only: the group keeps its teacher, and picking that teacher gives the class back. */
const setTeacher = async (teacherId: number | null | undefined) => {
  const session = target.value;
  if (!session || teacherId === undefined) return;
  teacherSaving.value = true;
  try {
    const updated = await sessionsApi.setSubstitute(session.id, teacherId);
    session.substitute = updated.substitute;
    session.group.teacher = updated.group.teacher;
    const teacher = teacherOf(session);
    success(teacher ? `Ora o ține ${accountName(teacher)}.` : "Ora a rămas fără profesor.");
  } catch (err: unknown) {
    error("Nu am putut schimba profesorul", apiErrorMessage(err));
  } finally {
    teacherSaving.value = false;
  }
};

const startCancel = (session: ClassSessionWithAttendance) => {
  target.value = session;
  reason.value = CANCEL_REASON;
  cancelling.value = true;
};

const startMove = (session: ClassSessionWithAttendance) => {
  target.value = session;
  reason.value = MOVE_REASON;
  // Prefilled with where the class is now, so an admin changes the one thing they mean to change
  // and the API's "the move changes nothing" refusal only fires when they really changed nothing.
  moveDate.value = session.date;
  moveStart.value = session.startTime.slice(0, 5);
  moveEnd.value = session.endTime.slice(0, 5);
  moveRoomId.value = session.room.id;
  moving.value = true;
};

const askReinstate = (session: ClassSessionWithAttendance) => {
  target.value = session;
  reinstating.value = true;
};

const confirmCancel = async () => {
  if (!target.value || reason.value.trim().length < 3) {
    error("Scrie un motiv", "Părintele primește motivul în email, deci nu poate lipsi.");
    return;
  }
  saving.value = true;
  try {
    await sessionsApi.cancelSession(target.value.id, { reason: reason.value.trim() });
    cancelling.value = false;
    await tell(target.value.id, "Ora a fost anulată");
  } catch (err: unknown) {
    error("Eroare", apiErrorMessage(err, "Nu s-a putut anula ora"));
  } finally {
    saving.value = false;
  }
};

const confirmMove = async () => {
  const session = target.value;
  if (!session || reason.value.trim().length < 3) {
    error("Scrie un motiv", "Părintele primește motivul în email, deci nu poate lipsi.");
    return;
  }
  saving.value = true;
  try {
    // Only what actually changed is sent: the API treats an absent field as "leave it", and
    // sending all four would make every move look like a four-way change in the note.
    await sessionsApi.moveSession(session.id, {
      reason: reason.value.trim(),
      // A cleared input is an empty string, which the API would refuse as a malformed date; it
      // means "leave it", the same as an unchanged one.
      date: moveDate.value && moveDate.value !== session.date ? moveDate.value : undefined,
      startTime:
        moveStart.value && moveStart.value !== session.startTime.slice(0, 5)
          ? moveStart.value
          : undefined,
      endTime:
        moveEnd.value && moveEnd.value !== session.endTime.slice(0, 5) ? moveEnd.value : undefined,
      roomId: moveRoomId.value === session.room.id ? undefined : moveRoomId.value,
    });
    moving.value = false;
    await tell(session.id, "Ora a fost mutată");
  } catch (err: unknown) {
    error("Eroare", apiErrorMessage(err, "Nu s-a putut muta ora"));
  } finally {
    saving.value = false;
  }
};

const confirmReinstate = async () => {
  if (!target.value) return;
  saving.value = true;
  try {
    await sessionsApi.reinstateSession(target.value.id);
    reinstating.value = false;
    await tell(target.value.id, "Ora se ține din nou");
  } catch (err: unknown) {
    error("Eroare", apiErrorMessage(err, "Nu s-a putut reactiva ora"));
  } finally {
    saving.value = false;
  }
};

// Recovering — E12/S9. Keyed on a group and a day rather than on `target`, because the class may
// have no row: the header button opens the dialog with a group select and a date field, a row's
// button opens it with both fixed.
const recovering = ref(false);
const recoverFromRow = ref(false);
const recoverGroupId = ref<number | undefined>(undefined);
const recoverDate = ref<string | undefined>(undefined);
const windowsLoading = ref(false);
const windowsError = ref("");
const windowsResult = ref<RescheduleWindows | null>(null);
const selectedWindowKey = ref<string | null>(null);

const recoverGroupItems = computed(() =>
  groups.value.map((group) => ({ value: group.id, label: group.name }))
);
const recoverGroupName = computed(
  () =>
    groups.value.find((group) => group.id === recoverGroupId.value)?.name ??
    target.value?.group.name ??
    ""
);
const allWindows = computed(() => windowsResult.value?.windows ?? []);
const showAllWindows = ref(false);
const shownWindows = computed(() =>
  showAllWindows.value
    ? allWindows.value
    : firstWindows(
        allWindows.value,
        target.value?.startTime ??
          groups.value.find((group) => group.id === recoverGroupId.value)?.startTime
      )
);
const windowsByDay = computed(() => groupWindowsByDay(shownWindows.value));
const selectedWindow = computed(
  () =>
    windowsResult.value?.windows.find((window) => windowKey(window) === selectedWindowKey.value) ??
    null
);

const loadWindows = async () => {
  selectedWindowKey.value = null;
  showAllWindows.value = false;
  windowsResult.value = null;
  windowsError.value = "";
  // `AdminDateField` publishes on every keystroke; a half-typed year is not a question yet.
  if (
    !recoverGroupId.value ||
    !recoverDate.value ||
    !/^\d{4}-\d{2}-\d{2}$/.test(recoverDate.value)
  ) {
    return;
  }
  windowsLoading.value = true;
  try {
    windowsResult.value = await sessionsApi.fetchRescheduleWindows({
      groupId: recoverGroupId.value,
      date: recoverDate.value,
    });
  } catch (err: unknown) {
    windowsError.value = apiErrorMessage(err, "Nu am putut citi ferestrele libere");
  } finally {
    windowsLoading.value = false;
  }
};

const startRecover = (
  session: ClassSessionWithAttendance | null,
  preset?: { groupId: number; date: string }
) => {
  target.value = session;
  reason.value = MOVE_REASON;
  recoverFromRow.value = session !== null;
  recoverGroupId.value = session
    ? session.group.id
    : (preset?.groupId ?? (groupId.value === "all" ? groups.value[0]?.id : groupId.value));
  recoverDate.value = session?.date ?? preset?.date ?? todayKey();
  recovering.value = true;
  void loadWindows();
};

// The free-entry form asks again on every change: the group and the day are the whole question.
watch([recoverGroupId, recoverDate], () => {
  if (recovering.value && !recoverFromRow.value) void loadWindows();
});

const confirmRecover = async () => {
  const chosen = selectedWindow.value;
  if (!chosen || !recoverGroupId.value || !recoverDate.value) {
    error("Alege când se ține ora");
    return;
  }
  if (reason.value.trim().length < 3) {
    error("Scrie un motiv", "Părintele primește motivul în email, deci nu poate lipsi.");
    return;
  }
  saving.value = true;
  try {
    // The whole window is sent, hour and room included: the API defaults to the class's own,
    // and a window in another room at the same hour would otherwise land in the old one.
    const moved = await sessionsApi.rescheduleSession({
      groupId: recoverGroupId.value,
      date: recoverDate.value,
      targetDate: chosen.date,
      startTime: chosen.startTime,
      endTime: chosen.endTime,
      roomId: chosen.roomId,
      reason: reason.value.trim(),
    });
    recovering.value = false;
    await tell(moved.id, "Ora a fost mutată");
  } catch (err: unknown) {
    error("Eroare", apiErrorMessage(err, "Nu s-a putut muta ora"));
  } finally {
    saving.value = false;
  }
};

onMounted(async () => {
  try {
    const [fetchedGroups, fetchedRooms, accounts] = await Promise.all([
      groupsApi.fetchGroups(),
      roomsApi.fetchRooms(),
      usersApi.fetchUsers(),
    ]);
    people.value = accounts;
    groups.value = fetchedGroups ?? [];
    rooms.value = fetchedRooms ?? [];
  } catch {
    // The filters are a convenience; the timetable itself is the screen. A failure to list groups
    // leaves "toate grupele" selected rather than an empty page.
  }
  await load();
  const asked = sessions.value.find((session) => String(session.id) === query.muta);
  if (asked) startRecover(asked);
  else if (askedDay && groups.value.some((group) => String(group.id) === query.grupa)) {
    startRecover(null, { groupId: Number(query.grupa), date: String(query.zi) });
  }
});
</script>
