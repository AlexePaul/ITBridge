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
      <UCard v-if="occupancy" variant="subtle">
        <div class="flex flex-col sm:flex-row sm:items-center gap-4">
          <div class="flex items-center gap-3 flex-1">
            <UIcon
              :name="occupancy.free > 0 ? 'i-lucide-armchair' : 'i-lucide-user-x'"
              class="text-2xl"
              :class="occupancy.free > 0 ? 'text-success' : 'text-warning'"
            />
            <div>
              <p class="font-bold text-lg">
                {{ occupancy.taken }} din
                {{ countOf(occupancy.capacity, "loc ocupat", "locuri ocupate") }}
              </p>
              <p class="text-sm text-muted">
                {{
                  occupancy.free > 0
                    ? countOf(occupancy.free, "loc liber", "locuri libere")
                    : "Grupa este plină. Copiii noi merg pe lista de așteptare."
                }}
                <!--
                  A seat offered to the list is not free until the family answers, so `free`
                  already leaves it out; saying so is what keeps "N din M" and "X libere" adding up.
                -->
                <template v-if="occupancy.held > 0">
                  ·
                  {{
                    occupancy.held === 1
                      ? "un loc oferit listei, în așteptarea răspunsului"
                      : `${countOf(occupancy.held, "loc oferit", "locuri oferite")} listei, în așteptarea răspunsului`
                  }}
                </template>
              </p>
            </div>
          </div>
          <UBadge
            v-if="occupancy.waiting > 0"
            class="w-fit"
            color="warning"
            variant="subtle"
            size="lg"
          >
            {{ occupancy.waiting }} pe listă
          </UBadge>
        </div>
      </UCard>

      <!-- Children in Group Section -->
      <UCard class="hover:shadow-lg transition-shadow">
        <template #header>
          <div class="flex items-center gap-2">
            <UIcon name="i-lucide-users" class="text-primary" />
            <h2 class="font-semibold">Copii</h2>
            <UBadge color="primary" variant="subtle">
              {{ childrenInGroup.length }}
            </UBadge>
          </div>
        </template>

        <div v-if="childrenInGroup.length > 0" class="space-y-3">
          <div
            v-for="child in childrenInGroup"
            :key="child.id"
            class="flex items-center justify-between p-4 border border-muted rounded-lg hover:bg-muted/50 transition-colors"
          >
            <div>
              <p class="font-semibold">
                {{ child.firstName }} {{ child.lastName }}
                <UBadge
                  v-if="onTrial.has(child.id)"
                  color="info"
                  variant="subtle"
                  size="sm"
                  class="ml-2"
                >
                  Probă
                </UBadge>
                <!-- E07/S8: seen in the list, not found in the binder at the wrong moment. -->
                <UBadge
                  v-if="withoutContract.has(child.id)"
                  color="warning"
                  variant="subtle"
                  size="sm"
                  class="ml-2"
                >
                  Fără contract
                </UBadge>
              </p>
            </div>
            <UButton
              color="neutral"
              variant="soft"
              class="min-h-11"
              icon="i-lucide-minus"
              :aria-label="`Scoate pe ${child.firstName} ${child.lastName} din grupă`"
              @click="askRemoveChild(child)"
            >
              Scoate
            </UButton>
          </div>
        </div>

        <div v-else class="text-center py-8">
          <UIcon name="i-lucide-inbox" class="mx-auto text-4xl text-muted mb-3" />
          <p class="text-muted">Niciun copil în grupă încă.</p>
        </div>
      </UCard>

      <!-- Add Children Section -->
      <UCard v-if="childrenWithoutGroup.length > 0" class="hover:shadow-lg transition-shadow">
        <template #header>
          <div class="flex items-center gap-2">
            <UIcon name="i-lucide-plus" class="text-secondary" />
            <h2 class="font-semibold">Copii fără grupă</h2>
            <UBadge color="secondary" variant="subtle">
              {{ childrenWithoutGroup.length }}
            </UBadge>
          </div>
        </template>

        <div class="space-y-3">
          <div
            v-for="child in childrenWithoutGroup"
            :key="child.id"
            class="flex items-center justify-between p-4 border border-muted rounded-lg hover:bg-muted/50 transition-colors"
          >
            <div>
              <p class="font-semibold">{{ child.firstName }} {{ child.lastName }}</p>
            </div>
            <UButton
              color="primary"
              variant="soft"
              class="min-h-11"
              icon="i-lucide-plus"
              @click="handleAddChild(child.id)"
            >
              Adaugă
            </UButton>
          </div>
        </div>
      </UCard>

      <!-- Waiting list -->
      <UCard v-if="waitlist.length > 0" class="hover:shadow-lg transition-shadow">
        <template #header>
          <div class="flex items-center gap-2">
            <UIcon name="i-lucide-clock" class="text-warning" />
            <h2 class="font-semibold">Listă de așteptare</h2>
            <UBadge color="warning" variant="subtle">{{ waitlist.length }}</UBadge>
          </div>
        </template>

        <p class="text-sm text-muted mb-4">
          În ordinea în care s-a cerut. Când se eliberează un loc, îl oferim automat primului de pe
          listă și îi trimitem un email.
        </p>

        <div class="space-y-3">
          <div
            v-for="(entry, index) in waitlist"
            :key="entry.id"
            class="flex items-center justify-between p-4 border border-muted rounded-lg"
          >
            <div class="flex items-center gap-3">
              <UBadge variant="subtle" color="secondary" class="w-8 justify-center">
                {{ index + 1 }}
              </UBadge>
              <div>
                <p class="font-semibold">
                  {{ entry.child?.firstName }} {{ entry.child?.lastName }}
                  <UBadge
                    :color="entry.status === 'OFFERED' ? 'warning' : 'neutral'"
                    variant="subtle"
                    size="sm"
                    class="ml-2"
                  >
                    {{ WAITLIST_STATUS_LABELS[entry.status] }}
                  </UBadge>
                </p>
                <p v-if="entry.note" class="text-sm text-muted">{{ entry.note }}</p>
                <p v-if="entry.respondBy" class="text-sm text-warning">
                  Așteptăm răspuns până pe {{ formatDeadline(entry.respondBy) }}
                </p>
              </div>
            </div>
            <UButton
              color="neutral"
              variant="ghost"
              size="sm"
              icon="i-lucide-x"
              @click="handleRemoveFromWaitlist(entry.id)"
            >
              Scoate
            </UButton>
          </div>
        </div>
      </UCard>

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
          lui se oferă primei familii de pe lista de așteptare, care primește un email.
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
          familia are 48 de ore să răspundă la email.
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
      "Copilul e pe lista de așteptare. Familia primește un email când se eliberează un loc."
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
