<template>
  <AdminPage
    :title="invoice ? `Factura pe ${formatMonth(invoice.monthIssued)}` : 'Factura'"
    :subtitle="family"
    :back-to="invoice ? `/admin/invoices/${invoice.monthIssued}` : '/admin/invoices'"
  >
    <template #actions>
      <UButton v-if="pdf" icon="i-lucide-download" class="min-h-11" @click="save">
        Descarcă
      </UButton>
    </template>

    <p v-if="loading" class="py-12 text-center text-muted">Se încarcă factura…</p>
    <AdminError v-else-if="loadError" :message="loadError" :on-retry="load" />

    <template v-else-if="invoice && pdf">
      <UAlert
        v-if="isTest"
        color="warning"
        variant="subtle"
        title="Factură de test"
        description="La una reală, aici și la părinte apare PDF-ul din SmartBill."
      >
        <template v-if="invoice.fiscalDocumentUrl" #actions>
          <UButton
            :to="invoice.fiscalDocumentUrl"
            target="_blank"
            rel="noopener"
            variant="outline"
            icon="i-lucide-external-link"
            class="min-h-11"
          >
            Vezi ciorna în SmartBill
          </UButton>
        </template>
      </UAlert>
      <PdfView :pdf="pdf" :label="`Factura familiei ${family}, în format PDF`">
        <template #failed="{ retry }">
          <AdminError
            message="Factura nu poate fi afișată aici. O poți deschide cu butonul de sus."
            :on-retry="retry"
          />
        </template>
      </PdfView>
    </template>
  </AdminPage>
</template>

<script setup lang="ts">
import { apiErrorMessage } from "~/composables/useApiError";
import { useInvoiceApi } from "~/composables/api/useInvoiceApi";
import { usePDFApi } from "~/composables/api/usePDFApi";
import { formatMonth } from "~/composables/useAdminFormat";
import type { Invoice } from "~/types/invoice.types";

definePageMeta({
  layout: "dashboard" as any,
  middleware: "admin-check" as any,
  title: "Factura PDF",
});

const invoiceId = Number(useRoute().params.invoiceId);
const { fetchInvoice } = useInvoiceApi();
const { fetchInvoicePdf, savePdf } = usePDFApi();

const loading = ref(true);
const loadError = ref<string | null>(null);
const invoice = ref<Invoice | null>(null);
const pdf = shallowRef<Blob | null>(null);

const family = computed(() =>
  `${invoice.value?.parent?.firstName ?? ""} ${invoice.value?.parent?.lastName ?? ""}`.trim()
);

/**
 * It went to SmartBill, or is going, and what came back is not SmartBill's: the API draws its own
 * only for a draft, and answers an error for a real invoice whose document is not there yet.
 */
const isTest = computed(
  () => !!invoice.value?.fiscalStatus && invoice.value.fiscalStatus !== "issued"
);

const load = async () => {
  loading.value = true;
  loadError.value = null;
  try {
    [invoice.value, pdf.value] = await Promise.all([
      fetchInvoice(invoiceId),
      fetchInvoicePdf(invoiceId),
    ]);
  } catch (err: unknown) {
    loadError.value = apiErrorMessage(err, "Nu s-a putut încărca factura.");
  } finally {
    loading.value = false;
  }
};

const save = () =>
  pdf.value && savePdf(pdf.value, `Factura IT Bridge School ${invoice.value?.monthIssued}.pdf`);

onMounted(load);
</script>
