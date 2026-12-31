<template>
  <section v-if="available" class="space-y-3 py-6">
    <h2 class="font-semibold">Factură de probă</h2>
    <p class="text-muted">
      Doar pe o familie de test{{
        familyMail.emailed
          ? ": primește emailul facturii, ca una adevărată."
          : ". Nu pleacă niciun email: cele către părinți sunt oprite."
      }}
      În SmartBill ajunge cel mult o ciornă. Apare la decembrie 2026, de unde o și ștergi.
    </p>
    <div class="flex flex-wrap items-end gap-3">
      <UFormField name="testAmount" label="Suma, în lei">
        <UInputNumber
          v-model="amount"
          :min="1"
          :max="10000"
          :step="0.5"
          :step-snapping="false"
          class="w-40"
        />
      </UFormField>
      <UButton
        variant="subtle"
        class="min-h-11"
        :loading="busy"
        :disabled="!amount"
        @click="confirmOpen = true"
      >
        Emite factura de probă
      </UButton>
    </div>
    <AdminConfirmModal
      v-model:open="confirmOpen"
      title="Emiți o factură de probă?"
      confirm-label="Emite proba"
      :loading="busy"
      @confirm="issue"
    >
      <template #body>
        <p>
          Familia {{ familyMail.emailed ? "primește emailul facturii și apare" : "apare" }} la De
          încasat până o ștergi. Continuă doar dacă e familia ta de test.
        </p>
      </template>
    </AdminConfirmModal>
  </section>
</template>

<script setup lang="ts">
import { useFamilyMailStore } from "~/stores/familyMailStore";
import { useInvoiceApi } from "~/composables/api/useInvoiceApi";
import { apiErrorMessage } from "~/composables/useApiError";
import { useNotifications } from "~/composables/useNotifications";

const familyMail = useFamilyMailStore();

/** Only while SmartBill is off or takes drafts: once it issues for real there is no such thing. */
const props = defineProps<{ parentId: number }>();

const invoiceApi = useInvoiceApi();
const { success, error } = useNotifications();
const available = ref(false);
const amount = ref(87.5);
const busy = ref(false);
const confirmOpen = ref(false);

onMounted(async () => {
  try {
    available.value = (await invoiceApi.fetchAutomation()).smartBillMode !== "live";
  } catch {
    // A tool for trying things out: without the answer it stays hidden.
    available.value = false;
  }
});

const issue = async () => {
  busy.value = true;
  try {
    const invoice = await invoiceApi.issueTestInvoice(props.parentId, amount.value);
    success("Factura de probă e emisă.");
    await navigateTo(`/admin/invoices/${invoice.monthIssued}`);
  } catch (err: unknown) {
    error(apiErrorMessage(err, "Nu am putut emite factura de probă."));
  } finally {
    confirmOpen.value = false;
    busy.value = false;
  }
};
</script>
