<template>
  <div class="page">
    <section class="section-lead">
      <span class="kicker">IT Bridge School</span>

      <template v-if="invoice">
        <h1 class="page-title">Factura pe {{ formatMonth(invoice.monthIssued) }}</h1>

        <p v-if="invoice.isTest" class="body-text test-note">
          <strong>Factură de test.</strong> Nu trebuie plătită.
        </p>

        <p class="lede">
          <template v-if="invoice.outstanding <= 0"> Factura este achitată. Vă mulțumim! </template>
          <template v-else>
            De plată: <strong>{{ formatLei(invoice.outstanding) }}</strong
            >, până pe {{ formatDateKey(invoice.dueOn) }}.
          </template>
        </p>
        <p class="body-text">
          Pe numele {{ invoice.billedTo }}, emisă pe {{ formatDateKey(invoice.dateIssued) }}.
          <template v-if="invoice.paid > 0 && invoice.outstanding > 0">
            Ați plătit deja {{ formatLei(invoice.paid) }} din {{ formatLei(invoice.amount) }}.
          </template>
        </p>

        <div v-if="invoice.outstanding > 0" class="card pay">
          <h2>Plata prin transfer bancar</h2>
          <p v-if="!invoice.paymentReference">
            Factura se pregătește. Datele de plată apar aici imediat ce este gata. Pentru întrebări,
            sunați-ne la <a :href="SCHOOL_PHONE_HREF" class="link">{{ SCHOOL_PHONE }}</a
            >.
          </p>
          <dl v-else-if="invoice.transfer">
            <CopyField
              label="IBAN"
              :value="invoice.transfer.iban"
              :copy-value="invoice.transfer.iban.replace(/\s/g, '')"
            />
            <CopyField label="Beneficiar" :value="invoice.transfer.beneficiary" />
            <CopyField label="Detaliile plății" :value="invoice.paymentReference" />
          </dl>
          <p v-else>
            Pentru datele de plată, sunați-ne la
            <a :href="SCHOOL_PHONE_HREF" class="link">{{ SCHOOL_PHONE }}</a
            >.
          </p>
          <p v-if="invoice.paymentReference && invoice.transfer" class="hint">
            Scrieți detaliile plății exact așa, ca să știm că ați plătit.
          </p>
        </div>

        <p v-if="pdfFailed" class="body-text pdf-failed" role="alert">
          Factura nu poate fi descărcată acum. Încercați din nou peste câteva minute sau sunați-ne
          la
          <a :href="SCHOOL_PHONE_HREF" class="link">{{ SCHOOL_PHONE }}</a
          >.
        </p>
        <p v-if="invoice.paymentReference" class="actions">
          <a :href="`/invoices/${publicId}/pdf`" class="btn btn-primary pdf"
            >Descarcă factura (PDF)</a
          >
        </p>
        <div v-if="invoice.paymentReference" ref="previewSpot" class="preview">
          <PdfView
            v-if="pdf"
            :pdf="pdf"
            :label="`Factura pe ${formatMonth(invoice.monthIssued)}, în format PDF`"
          />
        </div>
      </template>

      <template v-else-if="missing">
        <h1 class="page-title">Nu găsim factura</h1>
        <p class="lede">
          Linkul nu este complet sau factura a fost înlocuită. Deschideți-l din nou din mesaj sau
          sunați-ne la <a :href="SCHOOL_PHONE_HREF" class="link">{{ SCHOOL_PHONE }}</a
          >.
        </p>
      </template>

      <template v-else>
        <h1 class="page-title">Nu putem deschide factura acum</h1>
        <p class="lede">
          Încercați din nou peste câteva minute sau sunați-ne la
          <a :href="SCHOOL_PHONE_HREF" class="link">{{ SCHOOL_PHONE }}</a
          >.
        </p>
      </template>
    </section>
  </div>
</template>

<script setup lang="ts">
import { usePublicInvoiceApi } from "~/composables/api/usePublicInvoiceApi";
import { formatDateKey, formatLei, formatMonth } from "~/composables/useAdminFormat";
import { useSeo } from "~/composables/useSeo";
import { SCHOOL_PHONE, SCHOOL_PHONE_HREF } from "#shared/school";

/**
 * One invoice, for the family that got its link on WhatsApp. No account.
 *
 * **Read on the server**, unlike every other screen with a family's data: the API answers the
 * office's host, not the public site's, so a request from the browser would be refused by CORS.
 *
 * The title and description name nobody and no sum, because WhatsApp prints them in the chat.
 */
definePageMeta({ layout: "default" as any });

const route = useRoute();
const publicId = String(route.params.publicId);
const { fetchInvoice, fetchPdf } = usePublicInvoiceApi();

const { data: invoice, error } = await useAsyncData(`public-invoice-${publicId}`, () =>
  fetchInvoice(publicId)
);

/** Where the download route sends back a family whose PDF could not be fetched. */
const pdfFailed = computed(() => route.query.pdf === "indisponibil");
const missing = computed(() => error.value?.statusCode === 404);

if (import.meta.server && error.value) {
  const event = useRequestEvent();
  if (event) setResponseStatus(event, missing.value ? 404 : 503);
}

/**
 * The preview, asked for only when the reader gets near it: the sum and the IBAN come first, and the
 * drawing code is heavy on a phone's data. Extra to the page: when it fails nothing is drawn, and
 * the download button above still says why.
 */
const previewSpot = ref<HTMLElement | null>(null);
const pdf = shallowRef<Blob | null>(null);
let nearPreview: IntersectionObserver | null = null;

onMounted(() => {
  if (!previewSpot.value || typeof IntersectionObserver === "undefined") return;
  nearPreview = new IntersectionObserver(
    async (entries) => {
      if (!entries.some((entry) => entry.isIntersecting)) return;
      nearPreview?.disconnect();
      pdf.value = await fetchPdf(publicId).catch(() => null);
    },
    { rootMargin: "200px" }
  );
  nearPreview.observe(previewSpot.value);
});
onBeforeUnmount(() => nearPreview?.disconnect());

useSeo({
  title: "Factura dumneavoastră de la IT Bridge School",
  description: "Factura în PDF și datele pentru plata prin transfer bancar.",
  path: `/invoices/${publicId}`,
  noindex: true,
});
</script>

<style scoped>
.test-note {
  margin-top: var(--rhythm-1);
}

.pdf-failed {
  margin-top: var(--rhythm-1);
}

.pay {
  max-width: 560px;
  margin-top: var(--rhythm-1);
}

.pay h2 {
  font-size: 18px;
  margin: 0;
}

.pay dl,
.pay p {
  margin: 0;
}

.hint {
  font-size: 14px;
}

.preview {
  max-width: 800px;
  margin-top: var(--rhythm-1);
}

.pdf {
  min-height: 44px;
}
</style>
