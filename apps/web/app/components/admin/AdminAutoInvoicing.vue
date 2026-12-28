<template>
  <UCard v-if="status">
    <div class="space-y-4">
      <USwitch
        :model-value="status.enabled"
        :loading="saving"
        :disabled="saving"
        label="Facturile pleacă singure în fiecare lună"
        description="După ultima săptămână a lunii, din prezențe. Cu o zi înainte primești totalul, ca să te uiți."
        @update:model-value="toggle"
      />

      <div class="flex flex-wrap items-center gap-3 border-t border-default pt-4">
        <div class="min-w-48 flex-1">
          <p class="font-medium">{{ words.title }}</p>
          <p v-if="words.note" class="text-sm text-muted">{{ words.note }}</p>
        </div>
        <UButton
          :to="
            status.drafts > 0
              ? `/admin/invoices/${status.month}`
              : `/admin/invoices/emitere?luna=${status.month}`
          "
          :variant="words.issue ? 'solid' : 'soft'"
          class="min-h-11"
        >
          {{
            status.drafts > 0 ? "Vezi ciornele" : words.issue ? "Vezi și emite" : "Vezi calculul"
          }}
        </UButton>
      </div>

      <ul v-if="status.unmarked.length > 0" class="divide-y divide-default">
        <li v-for="row in status.unmarked" :key="row.sessionId">
          <NuxtLink
            :to="registerLink(row.sessionId, row.date)"
            class="flex min-h-12 items-center gap-3 py-2 hover:text-primary"
          >
            <span class="min-w-0 flex-1">
              {{ row.groupName }}
              <span class="block text-sm text-muted">{{
                classMoment(row.date, row.startTime)
              }}</span>
            </span>
            <span class="text-sm font-medium text-primary">Fă prezența</span>
          </NuxtLink>
        </li>
      </ul>

      <p v-if="status.smartBillMode !== 'live'" class="text-sm text-muted">
        {{
          status.smartBillMode === "draft"
            ? "SmartBill e pe ciorne: facturile de aici nu ajung încă la ANAF."
            : "SmartBill e oprit: facturile rămân doar în platformă."
        }}
      </p>
    </div>

    <!-- The month already taught, asked about: it may have been settled on paper, and an invoice
         nobody expected is worse than one press more. -->
    <UModal v-model:open="asking" :title="`Pleacă singure și facturile pe ${taughtMonth}?`">
      <template #body>
        <p>{{ taughtSum }}. Luna e terminată și nu e emisă încă.</p>
        <div class="mt-4 grid gap-2">
          <UButton class="min-h-11 justify-center" :loading="saving" @click="save(true, true)">
            Da, și {{ taughtMonth }}
          </UButton>
          <UButton
            class="min-h-11 justify-center"
            color="neutral"
            variant="outline"
            :disabled="saving"
            @click="save(true)"
          >
            Doar lunile care urmează
          </UButton>
        </div>
      </template>
    </UModal>
  </UCard>
</template>

<script setup lang="ts">
import { useInvoiceApi } from "~/composables/api/useInvoiceApi";
import { apiErrorMessage } from "~/composables/useApiError";
import { useNotifications } from "~/composables/useNotifications";
import { automationWords } from "~/composables/useAutoInvoicing";
import { formatLei, formatMonth } from "~/composables/useAdminFormat";
import { countOf } from "~/composables/useRomanianCount";
import { classMoment, registerLink } from "~/composables/useToday";
import type { AutoInvoicingStatus } from "~/types/invoice.types";

/** The switch that issues the month by itself, and where the next month stands. */
const { fetchAutomation, setAutomation } = useInvoiceApi();
const { success, error } = useNotifications();

const status = ref<AutoInvoicingStatus | null>(null);
const saving = ref(false);
const words = computed(() =>
  status.value ? automationWords(status.value) : { title: "", note: "", issue: false }
);

const asking = ref(false);
const taughtMonth = computed(() => (status.value ? formatMonth(status.value.month) : ""));
const taughtSum = computed(() =>
  status.value
    ? `${countOf(status.value.families, "familie", "familii")}, ${formatLei(status.value.total)}`
    : ""
);

const toggle = (enabled: boolean) => {
  if (enabled && status.value && status.value.state !== "teaching") {
    asking.value = true;
    return;
  }
  void save(enabled);
};

const save = async (enabled: boolean, withTaughtMonth = false) => {
  saving.value = true;
  try {
    status.value = await setAutomation(enabled, withTaughtMonth);
    asking.value = false;
    success(enabled ? "Facturile pleacă singure de acum." : "Facturile le emiți tu de acum.");
  } catch (err: unknown) {
    error(apiErrorMessage(err, "Nu am putut schimba setarea."));
  } finally {
    saving.value = false;
  }
};

onMounted(async () => {
  try {
    status.value = await fetchAutomation();
  } catch (err: unknown) {
    error(apiErrorMessage(err, "Nu am putut citi starea facturilor automate."));
  }
});
</script>
