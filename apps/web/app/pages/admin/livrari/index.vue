<template>
  <AdminPage
    title="Emailuri trimise"
    back-to="/admin/setari"
    subtitle="Ce emailuri au plecat, ce n-a plecat și de ce."
    width="xl"
  >
    <!-- The header numbers: every state present, even at zero. -->
    <div v-if="summary" class="grid grid-cols-2 sm:grid-cols-4 gap-3">
      <AdminStatTile
        v-for="state in states"
        :key="state"
        :value="summary[state]"
        :label="DELIVERY_STATUS_LABELS[state]"
        :pressed="filter.status === state"
        @select="toggleStatus(state)"
      />
    </div>

    <p v-if="heldNote" class="text-sm text-muted">{{ heldNote }}</p>

    <form class="flex flex-wrap items-end gap-3" @submit.prevent="load">
      <UFormField label="Destinatar" class="w-56">
        <UInput v-model="filter.to" placeholder="nume sau adresă" class="w-full" />
      </UFormField>
      <UFormField label="De la" class="w-40">
        <UInput v-model="filter.from" type="date" class="w-full" />
      </UFormField>
      <UFormField label="Până la" class="w-40">
        <UInput v-model="filter.until" type="date" class="w-full" />
      </UFormField>
      <UButton type="submit" variant="subtle" :loading="loading">Caută</UButton>
      <UButton v-if="anyFilter" variant="ghost" color="neutral" @click="clearFilters">
        Curăță
      </UButton>
    </form>

    <AdminLoading v-if="loading" />
    <AdminError v-else-if="loadError" :message="loadError" @retry="load" />

    <AdminEmpty
      v-else-if="records.length === 0"
      icon="i-lucide-mail-x"
      title="Niciun mesaj"
      :description="anyFilter ? 'Nimic pentru filtrele astea.' : 'Coada e goală.'"
    />

    <div v-else class="space-y-2">
      <!-- Said, not hidden: the list stops at the newest DELIVERY_PAGE, and a day of 1,440 messages
           or a family with 216 read as if that were all of them (QA of 27 September 2026). -->
      <p v-if="records.length >= DELIVERY_PAGE" class="text-sm border-l-2 border-warning pl-3 py-1">
        Se văd cele mai noi {{ countOf(DELIVERY_PAGE, "mesaj", "mesaje") }}; pot fi mai multe.
        Restrânge filtrul — o stare, o adresă sau un interval de zile — ca să le vezi pe celelalte.
      </p>
      <div
        v-for="record in records"
        :key="record.id"
        class="border border-muted rounded-lg p-4 bg-default"
      >
        <div class="flex items-start justify-between gap-4">
          <div class="min-w-0">
            <p class="font-medium">{{ record.subject }}</p>
            <p class="text-muted text-sm mt-0.5">
              <!-- The family the message was written to: for a row with no address, the only way to
                   know whom to phone. -->
              <template v-if="record.profile">
                <NuxtLink
                  :to="`/admin/profiles/${record.profile.id}`"
                  class="text-primary underline"
                  >{{ familyName(record.profile) }}</NuxtLink
                >
                ·
              </template>
              <span v-if="record.to">{{ record.to }}</span>
              <span v-else class="italic">fără destinatar</span>
              · <span class="tabular-nums">{{ formatDateKey(record.createdAt) }}</span>
              <span v-if="record.attempts > 0">
                · {{ countOf(record.attempts, "încercare", "încercări") }}</span
              >
            </p>
          </div>
          <UBadge :color="DELIVERY_STATUS_COLORS[record.status]" variant="subtle" class="shrink-0">
            {{ DELIVERY_STATUS_LABELS[record.status] }}
          </UBadge>
        </div>

        <!-- The two reasons look the same in a list and are fixed differently; the screen says which. -->
        <div
          v-if="record.undeliverableReason"
          class="mt-3 text-sm border-l-2 border-warning pl-3 space-y-0.5"
        >
          <p class="font-medium">
            {{ UNDELIVERABLE_REASON_LABELS[record.undeliverableReason] }}
          </p>
          <p class="text-muted">
            {{ UNDELIVERABLE_REASON_ACTIONS[record.undeliverableReason] }}
          </p>
        </div>

        <!-- The office reads the sentence; the provider's own words stay under it for whoever
             debugs — they are what a support ticket to the provider quotes. -->
        <div v-if="record.lastError" class="mt-3 text-sm space-y-0.5">
          <p class="text-error">{{ describeSendFailure(record.lastError) }}</p>
          <p class="text-xs text-muted font-mono break-all">
            Detaliu tehnic: {{ record.lastError }}
          </p>
        </div>

        <UButton
          variant="ghost"
          size="xs"
          class="mt-2"
          @click="expanded === record.id ? (expanded = null) : (expanded = record.id)"
        >
          {{ expanded === record.id ? "Ascunde mesajul" : "Vezi mesajul" }}
        </UButton>
        <pre
          v-if="expanded === record.id"
          class="mt-2 text-sm whitespace-pre-wrap font-sans text-muted"
          >{{ record.bodyText }}</pre>
      </div>
    </div>
  </AdminPage>
</template>

<script setup lang="ts">
import { apiErrorMessage } from "~/composables/useApiError";
import { useDeliveriesApi } from "~/composables/api/useDeliveriesApi";
import { useSystemApi } from "~/composables/api/useSystemApi";
import { formatDateKey } from "~/composables/useAdminFormat";
import { countOf } from "~/composables/useRomanianCount";

/** „Familia Popescu" reads as a name; an erased family's row is still a family to link to. */
const familyName = (profile: NonNullable<DeliveryRecord["profile"]>) =>
  [profile.firstName, profile.lastName].filter(Boolean).join(" ") || `Familia #${profile.id}`;
import type { DeliveryRecord, DeliveryStatus, DeliverySummary } from "~/types/delivery.types";
import {
  DELIVERY_STATUS_COLORS,
  DELIVERY_STATUS_LABELS,
  UNDELIVERABLE_REASON_ACTIONS,
  UNDELIVERABLE_REASON_LABELS,
  describeSendFailure,
} from "~/types/delivery.types";

/**
 * The delivery record — E17/S5.
 *
 * Read-only on purpose: nothing here retries, deletes or edits. A human-triggered retry is a
 * different decision, because it has to answer "and what if it was already delivered?".
 */
definePageMeta({
  layout: "dashboard" as any,
  middleware: "admin-check" as any,
  title: "Emailuri trimise",
});

const deliveriesApi = useDeliveriesApi();
const systemApi = useSystemApi();

const loading = ref(true);
const loadError = ref("");
const records = ref<DeliveryRecord[]>([]);
/** How many messages the list asks for; the API's own default, sent so the screen knows its edge. */
const DELIVERY_PAGE = 200;
const summary = ref<DeliverySummary | null>(null);
const expanded = ref<number | null>(null);

const states: DeliveryStatus[] = ["sent", "pending", "failed", "undeliverable"];

const filter = reactive<{ status?: DeliveryStatus; to: string; from: string; until: string }>({
  status: undefined,
  to: "",
  from: "",
  until: "",
});

const anyFilter = computed(
  () =>
    Boolean(filter.status) || Boolean(filter.to) || Boolean(filter.from) || Boolean(filter.until)
);

const load = async () => {
  loading.value = true;
  loadError.value = "";
  try {
    const [list, counts] = await Promise.all([
      deliveriesApi.fetchDeliveries({
        limit: DELIVERY_PAGE,
        status: filter.status,
        to: filter.to || undefined,
        from: filter.from || undefined,
        until: filter.until || undefined,
      }),
      deliveriesApi.fetchDeliverySummary(),
    ]);
    records.value = list;
    summary.value = counts;
  } catch (err: unknown) {
    loadError.value = apiErrorMessage(err, "Eroare la încărcarea livrărilor");
  } finally {
    loading.value = false;
  }
};

/** Mail switched off on the server, on purpose: why so much here waits. */
const heldNote = ref("");

onMounted(async () => {
  void load();
  try {
    const { mail } = await systemApi.fetchSystemStatus();
    if (!mail.sending)
      heldNote.value = "Trimiterea emailurilor e oprită, deci toate așteaptă aici.";
    else if (!mail.families)
      heldNote.value = "Pleacă doar emailurile către birou. Cele către părinți așteaptă aici.";
  } catch {
    // The list is the screen; without the answer it says nothing about sending.
  }
});

/** Clicking the same card again clears the filter — the count stays a count, not a mode. */
const toggleStatus = (state: DeliveryStatus) => {
  filter.status = filter.status === state ? undefined : state;
  void load();
};

const clearFilters = () => {
  filter.status = undefined;
  filter.to = "";
  filter.from = "";
  filter.until = "";
  void load();
};
</script>
