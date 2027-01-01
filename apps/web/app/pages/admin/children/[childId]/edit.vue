<template>
  <AdminPage :title="fullName || 'Copil'" :back-to="backTo">
    <template v-if="!notFound" #actions>
      <UButton
        :to="`/admin/attendance/children/${route.params.childId}`"
        variant="outline"
        color="neutral"
        icon="i-lucide-calendar-check"
        class="min-h-11"
      >
        Prezențe
      </UButton>
    </template>

    <!-- A child id that is not there showed an empty form and "Copilul nu a fost înscris în nicio
         grupă", having asked for the history of child NaN (QA of 27 September 2026). -->
    <AdminEmpty
      v-if="notFound"
      title="Copilul acesta nu există."
      description="Poate a fost șters, sau adresa e greșită. Caută-l în lista de copii."
      icon="i-lucide-user-x"
    />
    <template v-else>
      <!--
    E11/S1. The history is the answer to "which group was this child in last October" — the question
    the old single foreign key on `Child` could not answer at all, and the one that comes up when a
    family disputes an invoice.
  -->
      <UCard>
        <template #header>
          <h2 class="text-lg font-semibold">Grupa</h2>
        </template>

        <AdminLoading v-if="historyLoading" />

        <AdminEmpty
          v-else-if="history.length === 0"
          bare
          title="Copilul nu a fost înscris în nicio grupă."
          icon="i-lucide-history"
        />

        <div v-else class="space-y-3">
          <div
            v-for="entry in history"
            :key="entry.id"
            class="flex flex-col gap-3 rounded-lg border border-default p-4 sm:flex-row sm:items-start sm:justify-between bg-default"
          >
            <div>
              <p class="font-semibold">
                {{ entry.group?.name ?? "Grupă ștearsă" }}
                <UBadge
                  :color="entry.endDate === null ? 'success' : 'neutral'"
                  variant="subtle"
                  class="ml-2"
                >
                  {{ ENROLLMENT_STATUS_LABELS[entry.status] }}
                </UBadge>
              </p>
              <p class="text-sm text-muted">{{ periodOf(entry) }}</p>
              <p v-if="entry.exitReason" class="text-sm text-muted">{{ entry.exitReason }}</p>
            </div>
            <p v-if="entry.contractSignedAt" class="text-sm text-muted whitespace-nowrap">
              Contract {{ formatDate(entry.contractSignedAt) }}
            </p>
            <!-- E07/S8: an active enrolment with nothing on file says so, and takes the day here,
             without a detour through the list — a trial has no contract, so it shows nothing. -->
            <div
              v-else-if="entry.status === 'ACTIVE' && entry.endDate === null"
              class="flex flex-wrap items-end gap-2 sm:shrink-0"
            >
              <UFormField label="Contract semnat la" name="contractSignedAt">
                <AdminDateField
                  v-model="contractDay"
                  :max="today"
                  label="data semnării contractului"
                />
              </UFormField>
              <UButton
                color="warning"
                variant="soft"
                class="min-h-11"
                :loading="recordingContract"
                :disabled="recordingContract || !DATE_KEY_PATTERN.test(contractDay ?? '')"
                @click="recordContractFor(entry)"
              >
                Notează contractul
              </UButton>
            </div>
          </div>
        </div>

        <template v-if="!historyLoading" #footer>
          <!-- A child is in one group at a time (D6): in one, this moves them; in none, it seats
               them. -->
          <div class="flex flex-col gap-3 sm:flex-row sm:items-center">
            <USelect
              v-model="transferTargetId"
              :items="transferOptions"
              :placeholder="inForce ? 'Mută în altă grupă…' : 'Alege grupa…'"
              :aria-label="inForce ? 'Grupa în care se mută copilul' : 'Grupa copilului'"
              class="flex-1"
            />
            <UButton
              class="min-h-11 justify-center"
              :disabled="!transferTargetId || transferring"
              :loading="transferring"
              @click="handleTransfer()"
            >
              {{ inForce ? "Mută" : "Înscrie" }}
            </UButton>
            <UButton
              v-if="inForce"
              color="error"
              variant="ghost"
              class="min-h-11 justify-center"
              @click="leaveOpen = true"
            >
              Scoate din grupă
            </UButton>
          </div>
          <p class="mt-2 text-sm text-muted">
            {{
              inForce
                ? "Se mută de azi. Orele de până acum rămân la grupa veche."
                : "Vine de azi. Pentru probă sau altă zi de început, înscrie-l din pagina grupei."
            }}
          </p>
        </template>
      </UCard>
      <!--
      A child joined to the family it belongs with. Every `/proba` booking writes its own shell
      family, so two siblings booked one after the other are two families — no sibling price, and a
      second family nobody could remove (QA of 26 September 2026). The server refuses a family that
      has invoices, where a move would split what was billed.
    -->
      <AdminAdvanced hint="Numele, data nașterii, mutat în altă familie">
        <UForm :schema="schema" :state="state" class="space-y-5 w-full" @submit="handleSubmit">
          <div class="grid grid-cols-1 md:grid-cols-2 gap-4">
            <UFormField name="firstName">
              <template #label>Prenume<span class="text-error">*</span></template>
              <UInput v-model="state.firstName" placeholder="ex. Maria" />
            </UFormField>

            <UFormField name="lastName">
              <template #label>Nume<span class="text-error">*</span></template>
              <UInput v-model="state.lastName" placeholder="ex. Popescu" />
            </UFormField>
          </div>

          <UFormField name="birthDate">
            <template #label>Data nașterii<span class="text-error">*</span></template>
            <AdminDateField v-model="state.birthDate" :max="today" label="data nașterii" />
          </UFormField>

          <AdminFormActions submit-label="Salvează" :cancel-to="backTo" :loading="saving" />
        </UForm>
        <h2 class="mb-2 mt-6 font-semibold">Altă familie</h2>
        <p v-if="currentFamily" class="mb-3">
          Acum în familia
          <NuxtLink :to="`/admin/profiles/${currentFamily.id}`" class="underline"
            >{{ currentFamily.firstName }} {{ currentFamily.lastName }}</NuxtLink
          >.
        </p>
        <div class="flex flex-col sm:flex-row sm:items-center gap-3">
          <USelectMenu
            v-model="familyTargetId"
            :items="familyItems"
            value-key="value"
            placeholder="Mută în altă familie…"
            aria-label="Familia în care se mută copilul"
            class="flex-1"
          />
          <UButton
            color="warning"
            variant="soft"
            class="min-h-11"
            :disabled="!familyTargetId"
            @click="familyConfirmOpen = true"
          >
            Mută copilul
          </UButton>
        </div>
        <p class="text-sm text-muted mt-2">
          Pentru frații programați separat la probă: copilul trece cu înscrierile, prezențele și
          lucrările lui, iar familia rămasă goală se poate șterge din pagina ei.
        </p>
      </AdminAdvanced>
      <AdminConfirmModal
        v-model:open="familyConfirmOpen"
        title="Muți copilul în altă familie?"
        confirm-label="Mută"
        :loading="movingFamily"
        @confirm="moveFamily"
      >
        <template #body>
          <p>
            {{ state.firstName }} {{ state.lastName }} trece în familia {{ familyTargetLabel }}.
          </p>
        </template>
      </AdminConfirmModal>
      <AdminConfirmModal
        v-model:open="leaveOpen"
        title="Scoți copilul din grupă?"
        confirm-label="Scoate din grupă"
        danger
        :loading="leaving"
        @confirm="leaveGroup"
      >
        <template #body>
          <p>
            {{ fullName }} iese de azi din {{ inForce?.group?.name ?? "grupă" }}. Orele de până acum
            rămân, iar locul se oferă primei familii de pe lista de așteptare.
            {{
              familyMail.emailed
                ? ""
                : "Dacă așteaptă cineva, scrie-i pe WhatsApp: familia nu primește email."
            }}
          </p>
        </template>
      </AdminConfirmModal>
      <AdminConfirmModal
        v-model:open="transferWarningOpen"
        :title="inForce ? 'Îl muți totuși?' : 'Îl înscrii totuși?'"
        :confirm-label="inForce ? 'Mută oricum' : 'Înscrie oricum'"
        :loading="transferring"
        @confirm="handleTransfer(true)"
      >
        <template #body>
          <p>{{ transferWarning }}</p>
        </template>
      </AdminConfirmModal>
    </template>
  </AdminPage>
</template>

<script setup lang="ts">
import { useFamilyMailStore } from "~/stores/familyMailStore";
import * as z from "zod";
import type { FormSubmitEvent } from "@nuxt/ui";
import type { Child } from "~/types/child.types";
import { useChildrenStore } from "~/stores/childrenStore";
import { useChildrenApi } from "~/composables/api/useChildrenApi";
import { useNotifications } from "~/composables/useNotifications";
import { normalizeName } from "~/composables/useUtils";
import { useEnrollmentsApi } from "~/composables/api/useEnrollmentsApi";
import type { Enrollment } from "~/types/enrollment.types";
import { ENROLLMENT_STATUS_LABELS } from "~/types/enrollment.types";
import { useGroupsApi } from "~/composables/api/useGroupsApi";
import { useGroupsStore } from "~/stores/groupsStore";
import { apiErrorCode, apiErrorMessage } from "~/composables/useApiError";
import { DATE_KEY_PATTERN } from "~/composables/useDateField";
import { groupItems } from "~/composables/useMainLocation";
import type { Group } from "~/types/group.types";
import { todayKey } from "~/composables/useAttendanceCalendar";
import { useProfileApi } from "~/composables/api/useProfileApi";
import type { Profile } from "~/types/profile.types";

const route = useRoute();
const childrenStore = useChildrenStore();
const childrenApi = useChildrenApi();
const enrollmentsApi = useEnrollmentsApi();

const { success } = useNotifications();

const groupsApi = useGroupsApi();
const groupsStore = useGroupsStore();
const { error: notifyError } = useNotifications();

const history = ref<Enrollment[]>([]);
const historyLoading = ref(true);
/** The address names a child the API does not know. */
const notFound = ref(false);
const saving = ref(false);
/** Nobody enrols a child who is not born yet; the calendar stops at today. */
const today = todayKey();
const transferTargetId = ref<number | undefined>();
const transferring = ref(false);

// E07/S8: the day on the paper, recorded from here for the running enrolment. Defaults to today —
// most contracts are recorded the day they are signed — and the calendar stops there.
const contractDay = ref<string | undefined>(today);
const recordingContract = ref(false);

const recordContractFor = async (entry: Enrollment) => {
  const day = contractDay.value;
  if (!day || !DATE_KEY_PATTERN.test(day)) return;
  recordingContract.value = true;
  try {
    await enrollmentsApi.recordContract(entry.id, day);
    success("Contract consemnat", `Semnat la ${formatDate(day)}.`);
    history.value = (await enrollmentsApi.fetchHistory(Number(route.params.childId))) ?? [];
  } catch (err: unknown) {
    notifyError("Nu am putut consemna contractul", apiErrorMessage(err));
  } finally {
    recordingContract.value = false;
  }
};

/** The enrolment still running, if any. Only one can be, by D6. */
const inForce = computed(() => history.value.find((entry) => entry.endDate === null));

/** Every other active group — a transfer into the group the child is already in is refused anyway. */
const transferOptions = computed(() =>
  groupItems(groupsStore.groups.filter((group) => group.id !== inForce.value?.group?.id) as Group[])
);

const formatDate = (value: string) => new Intl.DateTimeFormat("ro-RO").format(new Date(value));

/** "din 10.01.2026" while it runs, "10.01.2026 – 31.03.2026" once it is history. */
const periodOf = (entry: Enrollment) =>
  entry.endDate === null
    ? `din ${formatDate(entry.startDate)}`
    : `${formatDate(entry.startDate)} – ${formatDate(entry.endDate)}`;

definePageMeta({
  layout: "dashboard" as any,
  middleware: "admin-check" as any,
  title: "Copil",
});

const familyMail = useFamilyMailStore();

const schema = z.object({
  firstName: z.string().min(1, "Prenumele este obligatoriu"),
  lastName: z.string().min(1, "Numele este obligatoriu"),
  // Required, because the column is `NOT NULL`: an emptied field used to pass as "optional", drop
  // out of the payload, and report success while the server kept the old date.
  birthDate: z
    .string({ error: "Data nașterii este obligatorie" })
    .regex(DATE_KEY_PATTERN, "Data nașterii nu este validă")
    .refine((value) => value <= today, "Data nașterii nu poate fi în viitor"),
});

type Schema = z.output<typeof schema>;

const state = reactive<{
  id: number;
  firstName: string;
  lastName: string;
  birthDate?: string;
  createdAt: string;
}>({
  id: 0,
  firstName: "",
  lastName: "",
  birthDate: undefined,
  createdAt: "",
});

const profileApi = useProfileApi();
const families = ref<Profile[]>([]);
const currentFamily = ref<{ id: number; firstName: string; lastName: string } | null>(null);
/** Back to the family, which is where a child is opened from. */
const backTo = computed(() =>
  currentFamily.value ? `/admin/profiles/${currentFamily.value.id}` : "/admin/children"
);
const fullName = ref("");
const familyTargetId = ref<number | undefined>(undefined);
const familyConfirmOpen = ref(false);
const movingFamily = ref(false);

const familyItems = computed(() =>
  families.value
    .filter((family) => family.id !== currentFamily.value?.id && !family.erasedAt)
    .map((family) => ({
      value: family.id,
      label: `${family.firstName} ${family.lastName}${family.email ? ` · ${family.email}` : family.phone ? ` · ${family.phone}` : ""}`,
    }))
);
const familyTargetLabel = computed(
  () => familyItems.value.find((item) => item.value === familyTargetId.value)?.label ?? ""
);

const moveFamily = async () => {
  if (!familyTargetId.value || movingFamily.value) return;
  movingFamily.value = true;
  try {
    const target = familyTargetId.value;
    await childrenApi.moveToFamily(Number(route.params.childId), target);
    familyConfirmOpen.value = false;
    success("Copilul a fost mutat", "Familia rămasă fără copii se poate șterge din pagina ei.");
    await navigateTo(`/admin/profiles/${target}`);
  } catch (err: unknown) {
    notifyError("Nu am putut muta copilul", apiErrorMessage(err));
  } finally {
    movingFamily.value = false;
  }
};

onMounted(async () => {
  try {
    families.value = await profileApi.fetchFamilies();
  } catch {
    // The picker stays empty; the rest of the page does not depend on it.
    families.value = [];
  }
  await childrenApi.fetchChildren();
  const childId = route.params.childId;
  const child: Child | undefined = childrenStore.getChildById(childId as string);
  if (!child) {
    notFound.value = true;
    historyLoading.value = false;
    return;
  }
  if (child) {
    state.id = child.id;
    state.firstName = child.firstName;
    state.lastName = child.lastName;
    fullName.value = `${child.firstName} ${child.lastName}`;
    state.birthDate = child.birthDate;
    state.createdAt = child.createdAt;
    currentFamily.value = child.parent ?? null;
  }

  try {
    await groupsApi.fetchGroups();
  } catch {
    // The transfer control simply has nothing to offer; the history below still loads.
  }

  try {
    history.value = (await enrollmentsApi.fetchHistory(Number(childId))) ?? [];
  } catch {
    // The form above is the point of this page; a history that failed to load should not stop it
    // from being usable.
    history.value = [];
  } finally {
    historyLoading.value = false;
  }
});

/**
 * E11/S6: the age check warns once and accepts the answer. The transfer used to show the warning as
 * a failure with nothing to press, so a child outside the band could never be moved — "a warning
 * with no way to answer is a block with the wrong name" (QA of 26 September 2026).
 */
const transferWarning = ref<string | null>(null);
const transferWarningOpen = ref(false);

const leaveOpen = ref(false);
const leaving = ref(false);

async function leaveGroup() {
  if (!inForce.value || leaving.value) return;
  leaving.value = true;
  try {
    await enrollmentsApi.closeEnrollment(inForce.value.id, { status: "WITHDRAWN" });
    leaveOpen.value = false;
    success("Copilul nu mai e în grupă");
    history.value = (await enrollmentsApi.fetchHistory(Number(route.params.childId))) ?? [];
  } catch (err: unknown) {
    notifyError("Copilul nu s-a putut scoate din grupă", apiErrorMessage(err));
  } finally {
    leaving.value = false;
  }
}

async function handleTransfer(acknowledgeWarnings = false) {
  if (!transferTargetId.value) return;
  transferring.value = true;
  try {
    const childId = Number(route.params.childId);
    const warned = acknowledgeWarnings ? { acknowledgeWarnings: true } : {};
    const moved = Boolean(inForce.value);
    if (moved)
      await enrollmentsApi.transfer({ childId, toGroupId: transferTargetId.value, ...warned });
    else await enrollmentsApi.enrol({ childId, groupId: transferTargetId.value, ...warned });
    transferWarningOpen.value = false;
    success(moved ? "Copilul a fost mutat" : "Copilul e în grupă");
    transferTargetId.value = undefined;
    history.value = (await enrollmentsApi.fetchHistory(Number(route.params.childId))) ?? [];
  } catch (err) {
    if (!acknowledgeWarnings && apiErrorCode(err) === "COMPATIBILITY_WARNINGS") {
      transferWarning.value = apiErrorMessage(err);
      transferWarningOpen.value = true;
      return;
    }
    // A full group, an inactive group — the server names each, and `useApiError` has the
    // Romanian sentence.
    notifyError("Copilul nu s-a putut muta", apiErrorMessage(err));
  } finally {
    transferring.value = false;
  }
}

async function handleSubmit(event: FormSubmitEvent<Schema>) {
  const childId = Number(route.params.childId);
  saving.value = true;
  try {
    // `createdAt` stays out of the payload: it cannot be edited. The birth date is already the
    // `YYYY-MM-DD` the API takes — `AdminDateField` keeps it that way.
    await childrenApi.updateChild(childId, {
      firstName: normalizeName(event.data.firstName),
      lastName: normalizeName(event.data.lastName),
      birthDate: event.data.birthDate,
    });
    success("Copilul a fost actualizat cu succes");
    await navigateTo(backTo.value);
  } catch (err) {
    notifyError("Copilul nu s-a putut salva", apiErrorMessage(err));
  } finally {
    saving.value = false;
  }
}
</script>
