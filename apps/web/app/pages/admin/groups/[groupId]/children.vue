<template>
  <AdminPage
    :title="group?.name ?? 'Grupa'"
    :subtitle="subtitle"
    back-to="/admin/groups"
    width="xl"
  >
    <template #actions>
      <UButton
        :to="`/admin/attendance/group/${route.params.groupId}`"
        color="neutral"
        variant="outline"
        icon="i-lucide-calendar-check"
        class="min-h-11"
      >
        Prezențe
      </UButton>
    </template>

    <div v-if="group" class="space-y-8">
      <!--
        Occupancy comes from the server, not from `childrenInGroup.length`. A trial holds a seat
        (D7) and its child is in the list below, with a badge. The difference between the two
        numbers used to be printed here as „probe programate"; all it ever measured was how old the
        list was, so a child just enrolled from another screen read as a trial nobody had booked.
      -->
      <div
        v-if="occupancy"
        class="space-y-3 rounded-lg border border-default bg-default px-4 py-4 sm:max-w-md"
      >
        <AdminSeats
          :taken="occupancy.taken"
          :held="occupancy.held"
          :capacity="occupancy.capacity"
        />
        <div>
          <p class="text-lg font-semibold">
            {{ occupancy.taken }} din
            {{ countOf(occupancy.capacity, "loc ocupat", "locuri ocupate") }}
          </p>
          <p class="text-muted">
            {{
              occupancy.free > 0
                ? countOf(occupancy.free, "loc liber", "locuri libere")
                : "Grupa este plină. Copiii noi merg pe lista de așteptare."
            }}
          </p>
          <!--
            A seat offered to the list is not free until the family answers, so `free` already
            leaves it out; saying so is what keeps "N din M" and "X libere" adding up.
          -->
          <p v-if="occupancy.held > 0" class="text-muted">
            {{
              occupancy.held === 1
                ? "Un loc oferit listei, în așteptarea răspunsului"
                : `${countOf(occupancy.held, "loc oferit", "locuri oferite")} listei, în așteptarea răspunsului`
            }}
          </p>
        </div>
      </div>

      <section>
        <h2 class="mb-3 text-lg font-semibold">Copiii din grupă</h2>
        <AdminListRow
          v-for="child in childrenInGroup"
          :key="child.id"
          :title="`${child.firstName} ${child.lastName}`"
        >
          <template #badges>
            <UBadge v-if="onTrial.has(child.id)" color="info" variant="subtle">Probă</UBadge>
            <!-- E07/S8: seen in the list, not found in the binder at the wrong moment. -->
            <UBadge v-if="withoutContract.has(child.id)" color="warning" variant="subtle">
              Fără contract
            </UBadge>
          </template>
          <template #actions>
            <UButton
              color="neutral"
              variant="ghost"
              class="min-h-11"
              :aria-label="`Scoate pe ${child.firstName} ${child.lastName} din grupă`"
              @click="askRemoveChild(child)"
            >
              Scoate
            </UButton>
          </template>
        </AdminListRow>
        <AdminEmpty
          v-if="childrenInGroup.length === 0"
          icon="i-lucide-users"
          title="Niciun copil în grupă încă."
        />
      </section>

      <section v-if="waitlist.length > 0">
        <h2 class="text-lg font-semibold">Lista de așteptare</h2>
        <p class="mb-3 mt-1 max-w-prose text-muted">
          În ordinea în care s-a cerut. Când se eliberează un loc, îl oferim automat primului de pe
          listă{{
            familyMail.emailed
              ? " și îi trimitem un email."
              : ". Familia nu primește email: scrie-i pe WhatsApp, are 48 de ore să răspundă."
          }}
        </p>
        <AdminListRow
          v-for="(entry, index) in waitlist"
          :key="entry.id"
          :title="`${index + 1}. ${entry.child?.firstName} ${entry.child?.lastName}`"
          :subtitle="entry.note ?? undefined"
        >
          <template #badges>
            <UBadge :color="entry.status === 'OFFERED' ? 'warning' : 'neutral'" variant="subtle">
              {{ WAITLIST_STATUS_LABELS[entry.status] }}
            </UBadge>
          </template>
          <p v-if="entry.respondBy" class="text-sm text-warning">
            Așteptăm răspuns până pe {{ formatDeadline(entry.respondBy) }}
          </p>
          <template #actions>
            <UButton
              color="neutral"
              variant="ghost"
              class="min-h-11"
              :aria-label="`Scoate pe ${entry.child?.firstName} ${entry.child?.lastName} de pe listă`"
              @click="handleRemoveFromWaitlist(entry.id)"
            >
              Scoate
            </UButton>
          </template>
        </AdminListRow>
      </section>

      <section v-if="childrenWithoutGroup.length > 0">
        <h2 class="mb-3 text-lg font-semibold">Copii fără grupă</h2>
        <AdminListRow
          v-for="child in childrenWithoutGroup"
          :key="child.id"
          :title="`${child.firstName} ${child.lastName}`"
        >
          <template #actions>
            <UButton
              variant="soft"
              class="min-h-11"
              :aria-label="`Adaugă pe ${child.firstName} ${child.lastName} în grupă`"
              @click="handleAddChild(child.id)"
            >
              Adaugă
            </UButton>
          </template>
        </AdminListRow>
      </section>

      <!--
        No save row here, deliberately. Every change on this screen is already written when it is
        made — `addChildToGroup` and `removeChildFromGroup` call the API and toast on their own —
        so the pair that used to sit here saved nothing and cancelled nothing: "Salvează
        Modificări" showed "Modificări salvate cu succes" over work that had been saved minutes
        earlier, and "Anulare" only navigated away. A button that claims to save when nothing is
        pending teaches the reader to expect an unsaved state that does not exist. The way out is
        "Înapoi", in the page header, which is what both of them actually did.
      -->
    </div>

    <AdminLoading v-else />

    <!--
      One click used to end the enrolment on the spot and offer the seat to the head of the waiting
      list, mailing that family — a misclick cost a child the place and could not be undone (QA of
      26 September 2026). Every other destructive action on these screens asks first.
    -->
    <AdminConfirmModal
      v-model:open="removeOpen"
      title="Scoți copilul din grupă?"
      confirm-label="Scoate din grupă"
      danger
      :loading="isLoading"
      @confirm="confirmRemoveChild"
    >
      <template #body>
        <p v-if="removeTarget">
          {{ removeTarget.firstName }} {{ removeTarget.lastName }} iese din grupă de azi, iar locul
          lui se oferă primei familii de pe lista de așteptare.
          {{
            familyMail.emailed
              ? "Familia primește un email."
              : "Dacă așteaptă cineva, scrie-i pe WhatsApp: familia nu primește email."
          }}
        </p>
      </template>
    </AdminConfirmModal>

    <AdminConfirmModal
      v-model:open="fullOpen"
      title="Grupa e plină"
      confirm-label="Pune pe lista de așteptare"
      :loading="isLoading"
      @confirm="addFullToWaitlist"
    >
      <template #body>
        <p>{{ fullMessage }}</p>
        <p class="text-sm text-muted mt-3">
          Pe listă, copilul primește primul loc care se eliberează, în ordinea cererilor, iar
          familia are 48 de ore să răspundă.
          {{
            familyMail.emailed ? "Află pe email." : "Nu primește email: îi scrii tu pe WhatsApp."
          }}
        </p>
      </template>
    </AdminConfirmModal>

    <UModal v-model:open="warningOpen" title="Confirmi înscrierea?">
      <template #body>
        <p>{{ warningMessage }}</p>
        <p class="text-sm text-muted mt-3">
          Poți continua — e un avertisment, nu o interdicție. Capacitatea sălii rămâne verificată
          separat.
        </p>
      </template>
      <template #footer>
        <div class="flex justify-end gap-2 w-full">
          <UButton color="neutral" variant="ghost" @click="warningOpen = false">Renunță</UButton>
          <UButton color="primary" @click="confirmWarning">Înscrie oricum</UButton>
        </div>
      </template>
    </UModal>
  </AdminPage>
</template>

<script setup lang="ts">
import { useFamilyMailStore } from "~/stores/familyMailStore";
import { countOf } from "~/composables/useRomanianCount";
import { formatTime, getWeekdayName } from "~/composables/useUtils";
import { useNotifications } from "~/composables/useNotifications";
import { useGroupsStore } from "~/stores/groupsStore";
import { useChildrenStore } from "~/stores/childrenStore";
import { useChildrenApi } from "~/composables/api/useChildrenApi";
import { useGroupsApi } from "~/composables/api/useGroupsApi";
import { useEnrollmentsApi } from "~/composables/api/useEnrollmentsApi";
import { apiErrorCode, apiErrorMessage } from "~/composables/useApiError";
import type { Group } from "~/types/group.types";
import type { Child } from "~/types/child.types";
import type { GroupOccupancy, WaitlistEntry } from "~/types/enrollment.types";
import { WAITLIST_STATUS_LABELS } from "~/types/enrollment.types";

definePageMeta({
  layout: "dashboard" as any,
  middleware: "admin-check" as any,
  title: "Grupa",
});

const familyMail = useFamilyMailStore();

const route = useRoute();
const { success, error } = useNotifications();
const groupsStore = useGroupsStore();
const childrenStore = useChildrenStore();
const childrenApi = useChildrenApi();
const groupsApi = useGroupsApi();
const enrollmentsApi = useEnrollmentsApi();

const group: Ref<Group | null> = ref(null);
const childrenInGroup: Ref<Child[]> = ref([]);
const childrenWithoutGroup: Ref<Child[]> = ref([]);
const occupancy: Ref<GroupOccupancy | null> = ref(null);
const waitlist: Ref<WaitlistEntry[]> = ref([]);
const isLoading = ref(false);

const warningOpen = ref(false);
const warningMessage = ref("");
const warningChildId = ref<number | null>(null);

/** "12.09.2026, ora 14:00" — the same shape as the deadline in the offer email. */
const formatDeadline = (value: string) =>
  new Intl.DateTimeFormat("ro-RO", {
    day: "2-digit",
    month: "2-digit",
    year: "numeric",
    hour: "2-digit",
    minute: "2-digit",
  }).format(new Date(value));

/**
 * Occupancy and the queue, re-read after anything that could change either.
 *
 * Kept as one call rather than adjusted by hand after each action: seats are also taken and freed
 * from other screens, so a local counter would drift.
 *
 * The members are asked for as of the end of next year, not today: a trial booked for next week, or
 * a pupil who starts next month, is in the list and on a seat already, and its row starts only then.
 */
const refreshSeats = async (groupId: number) => {
  try {
    const [seats, queue, members] = await Promise.all([
      enrollmentsApi.fetchOccupancy(groupId),
      enrollmentsApi.fetchWaitlist(groupId),
      enrollmentsApi.fetchMembers(groupId, `${Number(todayKey().slice(0, 4)) + 1}-12-31`),
    ]);
    occupancy.value = seats;
    waitlist.value = queue ?? [];
    onTrial.value = new Set(
      (members ?? [])
        .filter((entry) => entry.status === "TRIAL")
        .map((entry) => entry.child?.id)
        .filter((id): id is number => id !== undefined)
    );
    // E07/S8: the children sitting here on an active enrolment nobody has the signed paper for.
    // A trial is not one of them — a trial has no contract to sign.
    withoutContract.value = new Set(
      (members ?? [])
        .filter((entry) => entry.status === "ACTIVE" && entry.contractSignedAt === null)
        .map((entry) => entry.child?.id)
        .filter((id): id is number => id !== undefined)
    );
  } catch {
    // The rest of the page still works without these; showing a wrong number would be worse than
    // showing none.
    occupancy.value = null;
  }
};
const withoutContract = ref<Set<number>>(new Set());
const onTrial = ref<Set<number>>(new Set());

/** Who is in the group and who is in none, out of what the store holds now. */
const readRoster = (groupId: string) => {
  childrenInGroup.value = childrenStore.getChildrenByGroupId(groupId);
  childrenWithoutGroup.value = childrenStore.getChildrenWithoutGroup();
};

/** "Luni 16:00–17:30 · Drumul Taberei · Sala 1". */
const subtitle = computed(() => {
  const current = group.value;
  if (!current) return "";
  const where = current.room ? ` · ${current.room.location.name} · ${current.room.name}` : "";
  return `${getWeekdayName(current.weekday)} ${formatTime(current.startTime)}–${formatTime(current.endTime)}${where}`;
});

onMounted(async () => {
  const groupId = route.params.groupId as string;

  // Asked for on every visit, not only when the stores are empty. Children are enrolled from the
  // family page, the child page and the trial list too, and the installed app stays open for days:
  // a list kept from an earlier visit offered „Adaugă" on a child already sitting in this group,
  // and the server refused each press (28 December 2026).
  try {
    await Promise.all([groupsApi.fetchGroups(), childrenApi.fetchChildren()]);
  } catch (err: unknown) {
    error(apiErrorMessage(err, "Eroare la încărcarea grupului"));
  }

  group.value = groupsStore.getGroupById(groupId) || null;

  if (group.value) {
    readRoster(groupId);
    await refreshSeats(Number(groupId));
  } else {
    error("Grupul nu a fost găsit");
    navigateTo("/admin/groups");
  }
});

const handleAddChild = async (childId: number, acknowledgeWarnings = false) => {
  try {
    isLoading.value = true;
    const groupId = group.value?.id as string | number;
    await childrenApi.addChildToGroup(childId, String(groupId), acknowledgeWarnings);

    // Move child from without group to in group (for UI)
    const childIndex = childrenWithoutGroup.value.findIndex((c) => c.id === childId);
    if (childIndex !== -1) {
      const child = childrenWithoutGroup.value.splice(childIndex, 1)[0];
      childrenInGroup.value.push(child as Child);
    }
    await refreshSeats(Number(groupId));
    success("Copil adăugat la grup");
  } catch (err: unknown) {
    // E11/S6 refuses once with the ages named and accepts on the retry, so this is where the
    // question gets asked. A warning that could not be answered would be a block wearing the wrong
    // word; a warning answered silently would be no check at all.
    if (apiErrorCode(err) === "COMPATIBILITY_WARNINGS") {
      warningChildId.value = childId;
      warningMessage.value = apiErrorMessage(err);
      warningOpen.value = true;
      return;
    }
    // The refusal ends with "Poți pune copilul pe lista de așteptare", and until now nothing on any
    // screen could (QA of 26 September 2026): `POST /enrollments/waitlist` had no caller. The
    // sentence keeps its numbers — which class is full, and why — and the answer is one press away.
    if (apiErrorCode(err) === "GROUP_FULL") {
      fullChildId.value = childId;
      fullMessage.value = apiErrorMessage(err);
      fullOpen.value = true;
      return;
    }
    // Somebody enrolled the child while this page was open: say so, and stop offering the button.
    if (apiErrorCode(err) === "CHILD_ALREADY_ENROLLED") {
      error(apiErrorMessage(err));
      try {
        await childrenApi.fetchChildren();
        readRoster(route.params.groupId as string);
        await refreshSeats(Number(route.params.groupId));
      } catch {
        // The refusal is already on screen; the next visit reads the list again.
      }
      return;
    }
    // The API names the rest — a full group, a child already enrolled elsewhere, a family still
    // waiting for approval — and `useApiError` has the Romanian sentence for each.
    error(apiErrorMessage(err, "Eroare la adăugarea copilului"));
  } finally {
    isLoading.value = false;
  }
};

const confirmWarning = async () => {
  const childId = warningChildId.value;
  warningOpen.value = false;
  if (childId !== null) await handleAddChild(childId, true);
};

const fullOpen = ref(false);
const fullMessage = ref("");
const fullChildId = ref<number | null>(null);

const addFullToWaitlist = async () => {
  const childId = fullChildId.value;
  const groupId = Number(group.value?.id);
  if (childId === null || !groupId) return;
  try {
    isLoading.value = true;
    await enrollmentsApi.addToWaitlist({ childId, groupId });
    fullOpen.value = false;
    await refreshSeats(groupId);
    success(
      familyMail.emailed
        ? "Copilul e pe lista de așteptare. Familia primește un email când se eliberează un loc."
        : "Copilul e pe lista de așteptare. Când se eliberează un loc, scrie-i familiei pe WhatsApp."
    );
  } catch (err: unknown) {
    error(apiErrorMessage(err, "Nu am putut pune copilul pe lista de așteptare."));
  } finally {
    isLoading.value = false;
  }
};

const removeOpen = ref(false);
const removeTarget = ref<{ id: number; firstName: string; lastName: string } | null>(null);

const askRemoveChild = (child: { id: number; firstName: string; lastName: string }) => {
  removeTarget.value = child;
  removeOpen.value = true;
};

const confirmRemoveChild = async () => {
  const target = removeTarget.value;
  if (!target) return;
  await handleRemoveChild(target.id);
  removeOpen.value = false;
  removeTarget.value = null;
};

const handleRemoveChild = async (childId: number) => {
  try {
    isLoading.value = true;
    const groupId = group.value?.id as string | number;
    await childrenApi.removeChildFromGroup(childId, String(groupId));

    // Move child from in group to without group (for UI)
    const childIndex = childrenInGroup.value.findIndex((c) => c.id === childId);
    if (childIndex !== -1) {
      const child = childrenInGroup.value.splice(childIndex, 1)[0];
      childrenWithoutGroup.value.push(child as Child);
    }
    await refreshSeats(Number(groupId));
    success("Copil eliminat din grup");
  } catch (err: unknown) {
    error(apiErrorMessage(err, "Eroare la eliminarea copilului"));
  } finally {
    isLoading.value = false;
  }
};

const handleRemoveFromWaitlist = async (entryId: number) => {
  try {
    isLoading.value = true;
    await enrollmentsApi.removeFromWaitlist(entryId);
    await refreshSeats(Number(group.value?.id));
    success("Cererea a fost scoasă de pe listă");
  } catch (err: unknown) {
    error(apiErrorMessage(err, "Eroare la scoaterea de pe listă"));
  } finally {
    isLoading.value = false;
  }
};
</script>
