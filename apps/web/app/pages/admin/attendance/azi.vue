<template>
  <div class="w-full max-w-lg mx-auto space-y-6 sm:px-4 sm:py-2">
    <div class="flex items-start justify-between gap-3">
      <div class="flex min-w-0 items-start gap-1">
        <UButton
          to="/admin/dashboard"
          icon="i-lucide-chevron-left"
          variant="ghost"
          aria-label="Înapoi la Azi"
          class="-my-1.5 -ml-3 min-h-11 min-w-11 shrink-0 justify-center"
          :ui="{ leadingIcon: 'size-6' }"
        />
        <div class="min-w-0">
          <h1 class="text-2xl font-bold">
            {{ selectedSessionId && register ? register.session.groupName : "Prezența" }}
          </h1>
          <p class="text-muted tabular-nums">
            {{ dayText
            }}<template v-if="selectedSessionId && register"
              >, {{ register.session.startTime.slice(0, 5) }}–{{
                register.session.endTime.slice(0, 5)
              }}</template
            >
          </p>
        </div>
      </div>
      <UButton
        v-if="selectedSessionId"
        variant="ghost"
        class="-mr-2 -my-1.5 min-h-11 shrink-0"
        @click="pickAnother"
      >
        Altă oră
      </UButton>
    </div>
    <!-- Any day up to today, not today only (review of 26 September 2026): this is the one screen
         that can finish or correct a register already begun, so yesterday's forgotten one is
         finished here too. No later day — a mark is about a class that took place. -->
    <div v-if="!selectedSessionId" class="flex items-center gap-2">
      <UButton
        icon="i-lucide-chevron-left"
        variant="outline"
        class="min-h-11 min-w-11 justify-center shrink-0"
        aria-label="Ziua anterioară"
        @click="goToDay(shiftDay(day, -1))"
      />
      <AdminDateField
        :model-value="day"
        :max="today"
        label="ziua catalogului"
        class="flex-1"
        @update:model-value="(value: string | undefined) => value && goToDay(value)"
      />
      <UButton
        icon="i-lucide-chevron-right"
        variant="outline"
        class="min-h-11 min-w-11 justify-center shrink-0"
        aria-label="Ziua următoare"
        :disabled="isToday"
        @click="goToDay(shiftDay(day, 1))"
      />
    </div>

    <!-- Signed out, not refused: a 401 says nothing about the marks, so they stay on the phone and
         go once the teacher is back in — the login returns here, and opening the screen drains the
         queue. They used to be reverted and dropped as „refuzat" (review of 26 September 2026). -->
    <UCard v-if="signInNeeded" variant="subtle" class="border border-error">
      <div class="space-y-3 text-sm">
        <p class="flex items-center gap-2 font-medium">
          <UIcon name="i-lucide-log-in" class="shrink-0" />
          Sesiunea a expirat. Intră din nou în cont.
        </p>
        <p>
          {{
            pending.length === 1
              ? "Marcajul tău rămâne pe telefon"
              : `Cele ${pending.length} marcaje rămân pe telefon`
          }}
          și pleacă singure după autentificare. Nu se pierde nimic.
        </p>
        <UButton :to="signInLink" class="min-h-11">Intră în cont</UButton>
      </div>
    </UCard>

    <!-- The offline banner: how many marks wait, and a hand-crank for the impatient. -->
    <UCard v-else-if="pending.length > 0" variant="subtle" class="border border-warning">
      <div class="flex items-center justify-between gap-3">
        <div class="flex items-center gap-2 text-sm">
          <UIcon name="i-lucide-cloud-off" class="shrink-0" />
          <span>
            {{ countOf(pending.length, "marcaj așteaptă", "marcaje așteaptă") }}
            rețeaua. Se retrimit singure.
          </span>
        </div>
        <UButton variant="soft" class="min-h-11 shrink-0" :loading="flushing" @click="flushQueue">
          Retrimite
        </UButton>
      </div>
    </UCard>

    <div v-if="loadingSessions" class="py-12 text-center text-muted">Se încarcă…</div>

    <template v-else-if="!selectedSessionId">
      <div
        v-if="daySessions.length === 0"
        class="text-center py-12 border border-default bg-default rounded-lg space-y-2"
      >
        <UIcon name="i-lucide-calendar-off" class="text-4xl text-muted" />
        <template v-if="isToday">
          <p class="font-medium">Nicio ședință azi</p>
          <p class="text-sm text-muted">Orarul de azi nu are nimic programat.</p>
        </template>
        <template v-else>
          <p class="font-medium">Nicio ședință în ziua asta</p>
          <p class="text-sm text-muted">Orarul zilei n-a avut nimic programat sau s-a anulat.</p>
        </template>
      </div>

      <!-- More than one class that day: pick. One tap, targets sized for a thumb. -->
      <div v-else>
        <button
          v-for="session in daySessions"
          :key="session.id"
          type="button"
          class="sheet-row flex min-h-16 w-full items-center justify-between gap-4 px-4 py-3 text-left transition-colors hover:bg-elevated"
          @click="choose(session.id)"
        >
          <div>
            <p class="font-medium text-lg">{{ session.group.name }}</p>
            <p class="text-muted text-sm tabular-nums">
              {{ session.startTime.slice(0, 5) }}–{{ session.endTime.slice(0, 5)
              }}<template v-if="teacherLine(session)"> · {{ teacherLine(session) }}</template>
            </p>
          </div>
          <UBadge v-if="session.hasAttendance" color="success" variant="subtle">Marcată</UBadge>
          <UIcon v-else name="i-lucide-chevron-right" class="text-muted" />
        </button>
      </div>
    </template>

    <template v-else>
      <div v-if="loadingRegister" class="py-12 text-center text-muted">Se încarcă…</div>

      <template v-else-if="register">
        <!-- Most days everybody is there, so that is one tap, and the absent ones are the
             exceptions to correct. A child whose family announced the absence is left alone. -->
        <div class="flex items-center justify-between gap-3">
          <p class="text-muted text-sm tabular-nums">
            {{ markedCount }} din {{ countOf(register.entries.length, "copil", "copii") }}
          </p>
          <UButton
            v-if="unmarkedPresent.length > 0"
            icon="i-lucide-check-check"
            :variant="markedCount === 0 ? 'solid' : 'soft'"
            class="min-h-11"
            @click="markAllPresent"
          >
            {{ markedCount === 0 ? "Toți prezenți" : "Restul prezenți" }}
          </UButton>
        </div>
        <UAlert
          v-if="register.session.isVacation"
          color="info"
          variant="subtle"
          icon="i-lucide-palmtree"
          title="Oră de vacanță"
          description="Se plătește doar pentru copiii prezenți."
        />
        <UButton
          v-if="register.session.isVacation && markedCount === 0 && register.entries.length > 0"
          color="neutral"
          variant="outline"
          class="min-h-11 w-full justify-center"
          @click="markNobodyCame"
        >
          N-a venit nimeni
        </UButton>
        <p v-if="register.entries.length === 0" class="py-8 text-center text-muted">
          Niciun copil în grupă la ora asta.
        </p>

        <div>
          <div
            v-for="entry in register.entries"
            :key="entry.childId"
            class="sheet-row border-muted space-y-2 px-3 py-2.5"
          >
            <!-- One line a child, name and both answers, so that a whole class fits a phone. -->
            <div class="flex items-center gap-3">
              <div class="min-w-0 flex-1">
                <p class="text-lg font-medium leading-snug">
                  {{ entry.firstName }} {{ entry.lastName }}
                </p>
                <div class="flex flex-wrap items-center gap-1.5 empty:hidden">
                  <UBadge
                    v-if="entry.announcedAbsence"
                    :color="entry.announcedAbsence.inTime ? 'warning' : 'neutral'"
                    variant="subtle"
                  >
                    Anunțat
                  </UBadge>
                  <!-- E11/S4, as the desktop register already draws it: a trial sits there and is
                       marked like anyone else, but the teacher should know who is deciding. -->
                  <UBadge v-if="entry.trial" color="info" variant="subtle">Probă</UBadge>
                  <UBadge v-if="entry.type === 'make-up'" color="info" variant="subtle">
                    Recuperare
                  </UBadge>
                </div>
              </div>
              <!-- Saving and waiting are said; saved is the button's own colour. -->
              <!-- The room is kept, so a name does not wrap and unwrap under the thumb. -->
              <span class="-mx-1.5 size-4 shrink-0">
                <UIcon
                  v-if="rowState[entry.childId] === 'saving'"
                  name="i-lucide-loader-circle"
                  class="block size-4 animate-spin text-muted"
                />
                <UIcon
                  v-else-if="rowState[entry.childId] === 'queued'"
                  name="i-lucide-cloud-off"
                  class="block size-4 text-warning"
                />
              </span>
              <!-- The whole job: two targets a thumb cannot miss. -->
              <div class="grid shrink-0 grid-cols-2 gap-1.5">
                <UButton
                  class="min-h-12 justify-center px-3 text-base"
                  :color="entry.present === true ? 'success' : 'neutral'"
                  :variant="entry.present === true ? 'solid' : 'soft'"
                  :aria-pressed="entry.present === true"
                  @click="mark(entry, true)"
                >
                  Prezent
                </UButton>
                <UButton
                  class="min-h-12 justify-center px-3 text-base"
                  :color="entry.present === false ? 'error' : 'neutral'"
                  :variant="entry.present === false ? 'solid' : 'soft'"
                  :aria-pressed="entry.present === false"
                  @click="mark(entry, false)"
                >
                  Absent
                </UButton>
              </div>
            </div>

            <!-- What the family said, before the class. The teacher reads it and does not have
                 to make the call the button below offers. -->
            <p v-if="entry.announcedAbsence" class="text-sm text-muted">
              {{ entry.announcedAbsence.reason }}
            </p>

            <!-- A child from another group (E12/S4): the teacher has not met them, so the register
                 says who they are before the tap. -->
            <p v-if="entry.visitingFrom" class="text-sm text-muted">
              Vine de la grupa {{ entry.visitingFrom }}, doar săptămâna asta.
            </p>

            <!-- An **unannounced** absence is one tap from a call — the S7 detail. A family that
                 announced has already answered the question the call would ask. Today only: the
                 call is for a child who may be on the way, and on a past day the class is over and
                 a correction to the register is not news to ring a family with. -->
            <div
              v-if="isToday && entry.present === false && !entry.announcedAbsence"
              class="flex gap-2 empty:hidden"
            >
              <UButton
                v-for="call in callsFor(entry)"
                :key="call.phone"
                :to="`tel:${call.phone}`"
                variant="soft"
                color="warning"
                class="min-h-11 flex-1 justify-center"
                icon="i-lucide-phone"
              >
                {{ call.label }}
              </UButton>
            </div>
          </div>
        </div>

        <div v-if="markedCount === 0" class="flex flex-wrap gap-2">
          <UButton
            color="error"
            variant="ghost"
            icon="i-lucide-calendar-x"
            class="min-h-11"
            @click="cancelOpen = true"
          >
            Ora nu se ține
          </UButton>
          <UButton
            :to="moveLink"
            color="neutral"
            variant="ghost"
            icon="i-lucide-calendar-clock"
            class="min-h-11"
          >
            Mută ora
          </UButton>
        </div>

        <AdminAdvanced>
          <div class="space-y-4">
            <!-- E12/S8. The person in the room is the one who knows this was a holiday hour. It
                 changes nothing about the register, only what the hour costs (E15/S9). A week set
                 as optional in „Vacanțe" arrives already ticked. -->
            <label class="flex min-h-11 cursor-pointer select-none items-center gap-3">
              <UCheckbox
                :model-value="register.session.isVacation"
                :disabled="savingVacation"
                @update:model-value="(value) => setVacation(value === true)"
              />
              <span>Oră de vacanță, plătește doar cine vine</span>
            </label>
          </div>
        </AdminAdvanced>
      </template>

      <UCard v-else variant="subtle" class="border border-error">
        <p class="font-medium">{{ registerError }}</p>
      </UCard>
    </template>

    <AdminConfirmModal
      v-model:open="cancelOpen"
      title="Ora nu se ține?"
      confirm-label="Anulează ora"
      danger
      :loading="cancelling"
      @confirm="cancelClass"
    >
      <template #body>
        <UFormField label="Motivul" help="Îl citesc părinții, în email. Ora nu se facturează.">
          <UInput v-model="cancelReason" maxlength="500" class="w-full" />
        </UFormField>
      </template>
    </AdminConfirmModal>
  </div>
</template>

<script setup lang="ts">
import { teacherLine } from "~/composables/useTeachers";
import { countOf } from "~/composables/useRomanianCount";
import { apiErrorMessage } from "~/composables/useApiError";
import { useAttendanceApi } from "~/composables/api/useAttendanceApi";
import { useClassSessionsApi } from "~/composables/api/useClassSessionsApi";
import { useNotifications } from "~/composables/useNotifications";
import { todayKey } from "~/composables/useAttendanceCalendar";
import { useMarkQueue } from "~/composables/useMarkQueue";
import { registerDay, registerDayLabel, shiftDay } from "~/composables/useRegisterDay";
import type { ClassSessionWithAttendance } from "~/types/class-session.types";
import { SessionStatus } from "~/types/class-session.types";
import type { SessionRegister, SessionRegisterEntry } from "~/types/attendance.types";

/**
 * The tap-to-mark screen — E12/S6.
 *
 * A phone in a classroom: today's classes, the children of the chosen one, two thumb-sized targets
 * per child, and a save on every tap. `?ora=` opens one class directly: it is what a notification
 * and the rows of „Azi" link to. Any earlier day too, from `?zi=` (`useRegisterDay`): the
 * per-child save is what a half-taken register needs, so this is where one is finished.
 *
 * A tap that the network refuses goes into the local queue (`useMarkQueue`, over the storage in
 * `useAttendanceQueue`) and is retried when the connection returns — the server's upsert is
 * idempotent precisely so this screen can retry blindly.
 *
 * No photos, although the story sketch names them: `Child` has no photo field, and adding one is a
 * storage-and-consent question that belongs to E07/E14, not to this screen.
 */
definePageMeta({
  layout: "dashboard" as any,
  middleware: "admin-check" as any,
  title: "Prezența",
});

const attendanceApi = useAttendanceApi();
const classSessionsApi = useClassSessionsApi();
const { error, success } = useNotifications();

const route = useRoute();
const router = useRouter();

/** The class a notification or a row of „Azi" names: `?ora=<id>` opens straight on it. */
const classFrom = (query: unknown): number | null => {
  const id = Number(Array.isArray(query) ? query[0] : query);
  return Number.isInteger(id) && id > 0 ? id : null;
};

const today = todayKey();
/** The day on screen: `?zi=` when it names today or a day before; today otherwise. */
const day = ref(registerDay(route.query.zi, today));
const isToday = computed(() => day.value === today);
const dayText = computed(() => registerDayLabel(day.value));

const loadingSessions = ref(true);
const daySessions = ref<ClassSessionWithAttendance[]>([]);
const selectedSessionId = ref<number | null>(null);

const register = ref<SessionRegister | null>(null);
const registerError = ref("");
const loadingRegister = ref(false);

/** Per-row feedback: the tap saved, is saving, or waits for the network. */
const rowState = reactive<Record<number, "saving" | "saved" | "queued" | undefined>>({});

const queue = useMarkQueue({
  send: (queued) => attendanceApi.upsertMark(queued.sessionId, queued.childId, queued.present),
  onDelivered: (queued) => {
    // A tap still on its way owns the row; the queued mark it replaced is old news.
    if (queued.sessionId === selectedSessionId.value && rowState[queued.childId] !== "saving") {
      rowState[queued.childId] = "saved";
    }
  },
  onRefused: (_queued, err) => error(apiErrorMessage(err, "Un marcaj din coadă a fost refuzat")),
});
const { pending, flushing, signInNeeded } = queue;
const flushQueue = queue.flush;

/** The login form, told to come back to this very screen — where the queue drains on opening. */
const signInLink = computed(() => ({
  path: "/auth/login",
  query: { inapoi: route.fullPath },
}));

const markedCount = computed(
  () => register.value?.entries.filter((entry) => entry.present !== null).length ?? 0
);

/** Everybody nobody said anything about yet: not marked, and not announced as missing. */
const unmarkedPresent = computed(
  () =>
    register.value?.entries.filter((entry) => entry.present === null && !entry.announcedAbsence) ??
    []
);

const markAllPresent = () => {
  for (const entry of unmarkedPresent.value) void mark(entry, true);
};

/** A holiday class nobody came to: every child absent, so the class is done and costs nothing. */
const markNobodyCame = () => {
  for (const entry of register.value?.entries ?? []) void mark(entry, false);
};

const RELATION_CALLS = { mother: "Sună mama", father: "Sună tata" } as const;

/** Both parents, by who they are; one button when there is one number. */
const callsFor = (entry: SessionRegisterEntry) => {
  const label = (relation: SessionRegisterEntry["parentRelation"], fallback: string) =>
    relation === "mother" || relation === "father" ? RELATION_CALLS[relation] : fallback;
  const calls: { phone: string; label: string }[] = [];
  if (entry.parentPhone)
    calls.push({ phone: entry.parentPhone, label: label(entry.parentRelation, "Sună părintele") });
  if (entry.secondParentPhone && entry.secondParentPhone !== entry.parentPhone)
    calls.push({
      phone: entry.secondParentPhone,
      label: label(entry.secondParentRelation, "Sună celălalt părinte"),
    });
  return calls;
};

/** Picking by hand: the list and the days, even when the day has a single class. */
const picking = ref(false);

/**
 * The day's classes. The one named in the address opens by itself, and so does the only class of a
 * day — unless somebody is picking.
 */
const loadDay = async () => {
  const requested = day.value;
  loadingSessions.value = true;
  selectedSessionId.value = null;
  register.value = null;
  registerError.value = "";
  try {
    const sessions = await classSessionsApi.fetchSessions({
      dateFrom: requested,
      dateTo: requested,
    });
    // Another day was picked while this one loaded; its own load owns the screen.
    if (requested !== day.value) return;
    daySessions.value = sessions
      .filter((session) => session.status !== SessionStatus.CANCELLED)
      .sort((a, b) => a.startTime.localeCompare(b.startTime));
    const named = classFrom(route.query.ora);
    const target =
      daySessions.value.find((session) => session.id === named) ??
      (daySessions.value.length === 1 && !picking.value ? daySessions.value[0] : undefined);
    if (target) await openSession(target.id);
  } catch (err: unknown) {
    if (requested !== day.value) return;
    daySessions.value = [];
    error(apiErrorMessage(err, "Eroare la încărcarea orarului zilei"));
  } finally {
    if (requested === day.value) loadingSessions.value = false;
  }
};

/** Today stays the bare address, so the screen a teacher bookmarks is the one for the class now. */
const goToDay = (next: string) => {
  const target = registerDay(next, today);
  if (target === day.value) return;
  picking.value = true;
  void router.replace({ query: { zi: target === today ? undefined : target } });
};

const choose = (sessionId: number) => {
  void router.replace({ query: { ...route.query, ora: String(sessionId) } });
};

/** The timetable, with the move of this class already open. */
const moveLink = computed(() => `/admin/orar?zi=${day.value}&muta=${selectedSessionId.value}`);

const pickAnother = () => {
  picking.value = true;
  selectedSessionId.value = null;
  register.value = null;
  registerError.value = "";
  void router.replace({ query: { ...route.query, ora: undefined } });
};

// The query is the source of truth, so the browser's back button walks the days as well.
// The class with it: a notification tapped while the screen is open only changes the address.
watch(
  () => [route.query.zi, route.query.ora] as const,
  ([zi, ora]) => {
    const next = registerDay(zi, today);
    const named = classFrom(ora);
    if (next !== day.value) {
      day.value = next;
      void loadDay();
      return;
    }
    if (named === null || named === selectedSessionId.value) return;
    // A class the loaded list does not hold — moved, or added since — is worth asking about again.
    if (daySessions.value.some((session) => session.id === named)) void openSession(named);
    else void loadDay();
  }
);

onMounted(async () => {
  queue.load();
  window.addEventListener("online", queue.onBackOnline);

  await loadDay();

  if (pending.value.length > 0) void flushQueue();
});

onBeforeUnmount(() => {
  window.removeEventListener("online", queue.onBackOnline);
  queue.cancelRetry();
});

const savingVacation = ref(false);

/**
 * Saves the tick straight away, like every mark on this screen. Refused once the month is
 * invoiced — the server says so, and the box springs back to what the server holds.
 */
const setVacation = async (isVacation: boolean) => {
  if (!register.value || savingVacation.value) return;
  savingVacation.value = true;
  try {
    const updated = await classSessionsApi.setVacation(register.value.session.id, isVacation);
    register.value.session.isVacation = updated.isVacation;
  } catch (err: unknown) {
    error(apiErrorMessage(err, "Nu am putut salva bifa de vacanță"));
  } finally {
    savingVacation.value = false;
  }
};

const cancelOpen = ref(false);
const cancelling = ref(false);
const cancelReason = ref("Ora nu s-a putut ține");

const cancelClass = async () => {
  const session = register.value?.session;
  const reason = cancelReason.value.trim();
  if (!session || cancelling.value) return;
  if (reason.length < 3) {
    error("Scrie motivul: îl citesc părinții.");
    return;
  }
  cancelling.value = true;
  try {
    await classSessionsApi.cancelSession(session.id, { reason });
    cancelOpen.value = false;
    success("Ora a fost anulată");
    await navigateTo(`/admin/orar/anunta/${session.id}`);
  } catch (err: unknown) {
    error(apiErrorMessage(err, "Nu am putut anula ora."));
  } finally {
    cancelling.value = false;
  }
};

const openSession = async (sessionId: number) => {
  selectedSessionId.value = sessionId;
  loadingRegister.value = true;
  registerError.value = "";
  try {
    const loaded = await attendanceApi.fetchSessionRegister(sessionId);
    // Another class, or another day, was picked while this one loaded.
    if (selectedSessionId.value !== sessionId) return;
    // What the phone still holds for this class is the teacher's word, not yet the server's: the
    // row shows it, with the cloud icon, instead of whatever was there before the tap.
    for (const key of Object.keys(rowState)) delete rowState[Number(key)];
    for (const entry of loaded.entries) {
      const queued = queue.queuedFor(sessionId, entry.childId);
      if (!queued) continue;
      entry.present = queued.present;
      rowState[entry.childId] = "queued";
    }
    register.value = loaded;
  } catch (err: unknown) {
    if (selectedSessionId.value !== sessionId) return;
    register.value = null;
    registerError.value = apiErrorMessage(err, "Eroare la încărcarea catalogului");
  } finally {
    // Only the newest choice ends the loading; an older answer arriving late leaves it alone.
    if (selectedSessionId.value === sessionId) loadingRegister.value = false;
  }
};

/**
 * The tap. Optimistic: the button flips immediately, the request follows, and a refusal by the
 * network parks the mark in the queue rather than reverting the screen — the teacher's statement
 * stands, delivery is the phone's problem.
 */
const mark = async (entry: SessionRegisterEntry, present: boolean) => {
  if (!selectedSessionId.value) return;
  const sessionId = selectedSessionId.value;
  const tapId = (latestTap[entry.childId] ?? 0) + 1;
  latestTap[entry.childId] = tapId;
  entry.present = present;
  rowState[entry.childId] = "saving";

  const result = await queue.tap({ sessionId, childId: entry.childId, present });
  // A second tap on the same row made meanwhile owns it now; this answer is about an older one.
  if (latestTap[entry.childId] !== tapId || selectedSessionId.value !== sessionId) return;
  if (result.outcome === "saved") {
    rowState[entry.childId] = "saved";
  } else if (result.outcome === "refused") {
    // A 4xx is a real refusal (session cancelled, child gone) and deserves the toast. Not a 401 or
    // a 403: those come back as `signed-out`, queued, with the banner above asking for a login.
    rowState[entry.childId] = undefined;
    entry.present = null;
    error(apiErrorMessage(result.error, "Marcajul a fost refuzat"));
  } else {
    rowState[entry.childId] = "queued";
  }
};

/** Which tap on a row is the newest, so an older answer arriving late does not repaint it. */
const latestTap: Record<number, number> = {};
</script>
