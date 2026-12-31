<template>
  <AdminPage :title="`Facturile pe ${formatMonth(month)}`" back-to="/admin/invoices" width="xl">
    <AdminLoading v-if="loading" />

    <AdminError v-else-if="loadError" :message="loadError" @retry="load" />

    <AdminEmpty
      v-else-if="filteredInvoices.length === 0"
      title="Nu sunt facturi pentru această lună."
      description="Apar aici după ce pleacă."
      icon="i-lucide-file-text"
    />

    <div v-else>
      <!--
        E16/S3's progress, with the mode in words beside it: "în coadă" means one thing when the
        platform is sending and another when SMARTBILL_MODE is off, and only the second is news.
      -->
      <div v-if="fiscalQueue" class="mb-4 text-sm text-muted" role="status">
        <p>
          <strong>SmartBill:</strong> {{ SMARTBILL_MODE_LABELS[fiscalQueue.mode] }}.
          <template v-if="fiscalSummary"> Luna asta: {{ fiscalSummary }}.</template>
        </p>
        <p v-if="fiscalQueue.missing.length" class="text-error">
          Lipsesc setările {{ fiscalQueue.missing.join(", ") }} — facturile așteaptă în coadă.
        </p>
        <p v-if="fiscalQueue.lockedUntil" class="text-warning">
          SmartBill a blocat temporar accesul pentru prea multe cereri; coada reia singură după
          {{ formatTime(fiscalQueue.lockedUntil) }}.
        </p>
      </div>

      <!-- The way from the rehearsal to the real invoices, there only while there are drafts. -->
      <UCard v-if="draftCount > 0" class="mb-4 border border-warning" variant="subtle">
        <p class="font-semibold">{{ countOf(draftCount, "ciornă", "ciorne") }} pe luna asta</p>
        <p v-if="month < FIRST_PLATFORM_MONTH" class="mt-1 text-sm text-muted">
          E factura de probă. O ștergi când ai terminat cu ea.
        </p>
        <p v-else class="mt-1 text-sm text-muted">
          {{
            live
              ? "Nu sunt facturi: n-au fost emise și nu ajung la familii. Șterge-le, apoi emite luna."
              : "Sunt de probă: familiile nu primesc niciun email. Când sumele sunt bune, le ștergi, trecem SmartBill pe facturi adevărate și emiți luna."
          }}
        </p>
        <UButton
          class="mt-3 min-h-11"
          color="error"
          variant="soft"
          icon="i-lucide-trash"
          @click="draftsOpen = true"
        >
          Șterge ciornele lunii
        </UButton>
      </UCard>

      <p v-if="actionError" class="mb-4 text-sm text-error" role="alert">{{ actionError }}</p>

      <p v-if="whatsappProgress" class="mb-4 text-sm font-medium" role="status">
        {{ whatsappProgress }}
      </p>

      <!-- One card per family: a seven-column table hid its buttons off the side of a phone. -->
      <ul>
        <li v-for="invoice in filteredInvoices" :key="invoice.id" class="sheet-row px-4 py-3">
          <div class="flex flex-wrap items-center gap-x-4 gap-y-2">
            <div class="min-w-0 flex-1 basis-64">
              <!-- The sum on the family's own line, where the eye runs down the month. -->
              <p class="flex items-baseline justify-between gap-3 font-semibold">
                <span>{{ familyName(invoice) }}</span>
                <span class="shrink-0 text-lg tabular-nums">{{ formatLei(invoice.amount) }}</span>
              </p>
              <p class="mt-0.5 flex flex-wrap items-center gap-2 text-sm text-muted tabular-nums">
                <UBadge :color="getStatusColor(invoice.status)" variant="subtle">
                  {{ formatStatus(invoice.status) }}
                </UBadge>
                nr. {{ invoice.id }} · emisă {{ formatDate(invoice.dateIssued) }}
              </p>
              <p v-if="otherReceiver(invoice)" class="mt-0.5 text-sm text-muted">
                Mesajul merge la {{ otherReceiver(invoice) }}
              </p>
              <p
                v-if="invoice.whatsappOpenedAt"
                class="mt-0.5 flex items-center gap-1 text-sm text-success"
              >
                <UIcon name="i-lucide-check" class="size-4" />
                WhatsApp deschis {{ formatDate(invoice.whatsappOpenedAt) }}
              </p>
              <p v-else-if="onItsWay(invoice)" class="mt-0.5 text-sm text-muted">
                Se pregătește în SmartBill. Butonul de WhatsApp apare singur.
              </p>
              <p v-else-if="unsent(invoice)" class="mt-0.5 text-sm text-muted">
                Ciornă, nu e factură.
              </p>
              <p v-else-if="missingNumber(invoice)" class="mt-0.5 text-sm text-warning">
                Fără număr de telefon.
                <NuxtLink :to="`/admin/profiles/${invoice.parent?.id}`" class="underline">
                  Adaugă-l
                </NuxtLink>
              </p>
            </div>
            <div class="ml-auto flex flex-wrap items-center justify-end gap-2 sm:min-w-64">
              <UButton
                v-if="whatsappFor(invoice)"
                :to="whatsappFor(invoice)!"
                target="_blank"
                rel="noopener"
                color="success"
                :variant="invoice.whatsappOpenedAt ? 'ghost' : 'soft'"
                icon="i-lucide-message-circle"
                class="min-h-11"
                :aria-label="`Trimite pe WhatsApp factura familiei ${familyName(invoice)}`"
                @click="markOpened(invoice)"
              >
                WhatsApp
              </UButton>
              <!-- A free month is a 0-lei row with nothing to print (E15/S6): no button that can
                   only lead to "there is no invoice". -->
              <UButton
                v-if="invoice.status !== 'waived' && !leftoverDraft(invoice)"
                variant="ghost"
                icon="i-lucide-file-text"
                class="min-h-11"
                :aria-label="`Vezi PDF-ul facturii familiei ${familyName(invoice)}`"
                @click="() => visualisePDF(invoice.id)"
              >
                PDF
              </UButton>
              <!--
                The way out of a month issued by mistake, which two refusals already pointed to and
                no screen offered (QA of 26 September 2026). Not for a fiscal document: that is
                corrected in SmartBill, by a reversal.
              -->
              <UButton
                v-if="!hasFiscalDocument(invoice)"
                variant="ghost"
                color="neutral"
                icon="i-lucide-trash"
                class="min-h-11 min-w-11 justify-center"
                :aria-label="`Șterge factura familiei ${familyName(invoice)}`"
                @click="askDelete(invoice)"
              />
            </div>
          </div>
          <div v-if="invoice.fiscalStatus" class="mt-3 flex flex-col gap-1">
            <UBadge
              :color="FISCAL_STATUS_COLORS[invoice.fiscalStatus]"
              variant="subtle"
              class="self-start"
            >
              {{
                invoice.fiscalStatus === "pending" &&
                invoice.parent &&
                !invoice.parent.smartBillClient
                  ? "Așteaptă clientul din SmartBill"
                  : FISCAL_STATUS_LABELS[invoice.fiscalStatus]
              }}
              <template v-if="invoice.fiscalNumber">
                &nbsp;{{ invoice.fiscalSeries }} {{ invoice.fiscalNumber }}
              </template>
            </UBadge>
            <a
              v-if="invoice.fiscalDocumentUrl"
              :href="invoice.fiscalDocumentUrl"
              target="_blank"
              rel="noopener noreferrer"
              class="text-xs underline"
              :aria-label="`Deschide în SmartBill documentul familiei ${familyName(invoice)}`"
            >
              Deschide în SmartBill
            </a>
            <p v-if="invoice.fiscalLastError" class="text-xs text-muted max-w-xs">
              {{ invoice.fiscalLastError }}
            </p>

            <!-- Refused: fixed somewhere else, then sent again from here. -->
            <UButton
              v-if="invoice.fiscalStatus === 'failed'"
              size="sm"
              variant="outline"
              class="self-start min-h-11"
              :loading="busy === invoice.id"
              :aria-label="`Retrimite în SmartBill factura familiei ${familyName(invoice)}`"
              @click="retry(invoice)"
            >
              Retrimite
            </UButton>

            <!--
                    Under review: the answer was lost and the series moved. The platform does not
                    adopt a fiscal number it never saw come back — somebody reads it in SmartBill.
                  -->
            <div v-if="invoice.fiscalStatus === 'review'" class="flex flex-col gap-1">
              <UInput
                v-model="confirmNumbers[invoice.id]"
                size="sm"
                inputmode="numeric"
                :placeholder="suggestedNumber(invoice)"
                :aria-label="`Numărul fiscal din SmartBill pentru factura familiei ${familyName(invoice)}`"
              />
              <div class="flex gap-2 flex-wrap">
                <UButton
                  size="sm"
                  class="min-h-11"
                  :loading="busy === invoice.id"
                  :disabled="!confirmNumberFor(invoice)"
                  :aria-label="`Confirmă numărul fiscal al facturii familiei ${familyName(invoice)}`"
                  @click="confirm(invoice)"
                >
                  E emisă cu numărul ăsta
                </UButton>
                <UButton
                  size="sm"
                  variant="outline"
                  class="min-h-11"
                  :loading="busy === invoice.id"
                  :aria-label="`Nu există în SmartBill, retrimite factura familiei ${familyName(invoice)}`"
                  @click="retry(invoice)"
                >
                  Nu există, retrimite
                </UButton>
              </div>
            </div>
          </div>
        </li>
      </ul>
    </div>

    <AdminConfirmModal
      v-model:open="deleteOpen"
      title="Ștergi factura?"
      confirm-label="Șterge factura"
      danger
      :loading="deleting"
      @confirm="confirmDelete"
    >
      <template #body>
        <p v-if="deleteTarget">
          Factura familiei {{ familyName(deleteTarget) }} pe {{ formatMonth(month) }} dispare, iar
          luna se poate emite din nou pentru familie, din Facturi. O factură cu plăți pe ea nu se
          șterge.
        </p>
      </template>
    </AdminConfirmModal>
    <AdminConfirmModal
      v-model:open="draftsOpen"
      :title="`Ștergi ciornele pe ${formatMonth(month)}?`"
      confirm-label="Șterge ciornele"
      danger
      :loading="deleting"
      @confirm="confirmDeleteDrafts"
    >
      <template #body>
        <p>
          {{ countOf(draftCount, "ciornă dispare", "ciorne dispar") }} din platformă, iar luna se
          poate emite din nou. Prezențele, „Altă sumă” și corecturile rămân.
        </p>
        <p class="mt-2">
          În SmartBill le ștergi de acolo, din Facturi emise: el nu ne lasă să ștergem ciorne.
        </p>
      </template>
    </AdminConfirmModal>
  </AdminPage>
</template>

<script setup lang="ts">
import { formatLei, formatMonth } from "~/composables/useAdminFormat";
import { countOf } from "~/composables/useRomanianCount";
import { useInvoiceApi } from "~/composables/api/useInvoiceApi";
import { FIRST_PLATFORM_MONTH } from "~/composables/useAutoInvoicing";
import { invoiceWhatsappLink } from "~/composables/useInvoiceMessage";
import { useNotifications } from "~/composables/useNotifications";
import { whatsappLink } from "~/composables/useWhatsappLink";
import { apiErrorMessage } from "~/composables/useApiError";
import type { FiscalQueueStatus, Invoice } from "~/types/invoice.types";
import {
  FISCAL_STATUS_COLORS,
  FISCAL_STATUS_LABELS,
  SMARTBILL_MODE_LABELS,
} from "~/types/invoice.types";

definePageMeta({
  layout: "dashboard" as any,
  middleware: "admin-check" as any,
  title: "Facturi pe Lună",
});

const route = useRoute();
const invoiceApi = useInvoiceApi();
const invoices: Ref<Invoice[]> = ref([]);
const loading = ref(true);
const loadError = ref<string | null>(null);
const month = computed(() => route.params.month as string);

const filteredInvoices = computed(() =>
  invoices.value.filter((inv) => inv.monthIssued === month.value)
);

const live = computed(() => fiscalQueue.value?.mode === "live");
const draftCount = computed(
  () =>
    filteredInvoices.value.filter((invoice) => clearable.value.includes(invoice.fiscalStatus!))
      .length
);
/** What „Șterge ciornele lunii” takes: while SmartBill is on drafts, also those still on their way. */
const clearable = computed((): string[] =>
  fiscalQueue.value?.mode === "draft" ? ["draft", "pending", "failed"] : ["draft"]
);
/** A draft the family is not told of: no WhatsApp. The test invoice keeps its button. */
const unsent = (invoice: Invoice) => invoice.fiscalStatus === "draft" && !invoice.paymentReference;
/** A draft from before SmartBill issued for real: no document and no message. */
const leftoverDraft = (invoice: Invoice) => live.value && invoice.fiscalStatus === "draft";

const siteUrl = useRuntimeConfig().public.siteUrl as string;
const whatsappFor = (invoice: Invoice) => invoiceWhatsappLink(invoice, siteUrl);

/** Ready to send, and nobody to send it to. */
const missingNumber = (invoice: Invoice) =>
  invoice.status !== "waived" && !whatsappLink(invoice.contactPhone);

/** SmartBill numbers a month's invoices over a few minutes; there is nothing to send until then. */
const onItsWay = (invoice: Invoice) =>
  invoice.status !== "waived" &&
  !invoice.paymentReference &&
  (invoice.fiscalStatus === "pending" || invoice.fiscalStatus === "uncertain");

/** The other parent, when the number the chat opens is theirs and not the billed parent's. */
const otherReceiver = (invoice: Invoice) => {
  const family = invoice.parent;
  if (!family?.messagesToSecond || !family.secondFirstName || !family.secondPhone) return "";
  return `${family.secondFirstName} ${family.secondLastName ?? ""}`.trim();
};

/** "Opened", never "sent": the platform cannot see what happens inside WhatsApp. */
const whatsappProgress = computed(() => {
  const billed = filteredInvoices.value.filter(
    (invoice) => invoice.status !== "waived" && !unsent(invoice)
  );
  if (billed.length === 0) return "";
  const opened = billed.filter((invoice) => invoice.whatsappOpenedAt).length;
  const unreachable = billed.filter(missingNumber).length;
  return (
    `WhatsApp deschis la ${opened} din ${billed.length}` +
    (unreachable > 0 ? ` · ${unreachable} fără număr de telefon` : "")
  );
});

const { success, error: notifyError } = useNotifications();
const markOpened = async (invoice: Invoice) => {
  const before = invoice.whatsappOpenedAt;
  const tick = (openedAt: string | null) => {
    const row = invoices.value.find((candidate) => candidate.id === invoice.id);
    if (row) row.whatsappOpenedAt = openedAt;
  };
  tick(new Date().toISOString());
  try {
    await invoiceApi.markWhatsappOpened(invoice.id);
  } catch (err: unknown) {
    tick(before);
    notifyError(apiErrorMessage(err, "Nu am putut bifa factura ca deschisă în WhatsApp."));
  }
};

const totalAmount = computed(() =>
  filteredInvoices.value.reduce((sum, inv) => sum + inv.amount, 0)
);

const paidCount = computed(
  () => filteredInvoices.value.filter((inv) => inv.status === "paid").length
);

const formatDate = (date: string) => {
  const d = new Date(date);
  return d.toLocaleDateString("ro-RO", {
    year: "numeric",
    month: "2-digit",
    day: "2-digit",
  });
};

const formatStatus = (status: string) => {
  const statusMap: Record<string, string> = {
    paid: "Plătit",
    pending: "Neplătită",
    overdue: "Depășit",
    waived: "Fără plată",
  };
  return statusMap[status] || status;
};

const getStatusColor = (
  status: string
): "success" | "warning" | "error" | "primary" | "secondary" | "neutral" | "info" | undefined => {
  const colorMap: Record<string, "success" | "warning" | "error"> = {
    paid: "success",
    pending: "warning",
    overdue: "error",
  };
  return colorMap[status];
};

const fiscalQueue = ref<FiscalQueueStatus | null>(null);
const actionError = ref<string | null>(null);
const busy = ref<number | null>(null);
const confirmNumbers = ref<Record<number, string>>({});

/** "12 emise, 3 în coadă, 1 refuzată" — only the states that have something in them. */
const fiscalSummary = computed(() => {
  if (!fiscalQueue.value) return "";
  return (
    (Object.entries(fiscalQueue.value.counts) as [keyof typeof FISCAL_STATUS_LABELS, number][])
      // Drafts have their own card.
      .filter(([state, count]) => count > 0 && state !== "draft")
      .map(([state, count]) => `${count} ${FISCAL_STATUS_LABELS[state].toLowerCase()}`)
      .join(", ")
  );
});

const familyName = (invoice: Invoice) =>
  `${invoice.parent?.firstName ?? ""} ${invoice.parent?.lastName ?? ""}`.trim() || `#${invoice.id}`;

/**
 * The number the series was at when the answer went missing, zero-padded like the numbers
 * SmartBill already gave this month — a suggestion to compare against SmartBill, not an answer.
 */
const suggestedNumber = (invoice: Invoice) => {
  if (invoice.fiscalExpectedNumber === null) return "Numărul din SmartBill";
  const width = filteredInvoices.value.find((row) => row.fiscalNumber)?.fiscalNumber?.length ?? 0;
  return String(invoice.fiscalExpectedNumber).padStart(width, "0");
};

const confirmNumberFor = (invoice: Invoice) => (confirmNumbers.value[invoice.id] ?? "").trim();

const formatTime = (iso: string) =>
  new Date(iso).toLocaleTimeString("ro-RO", { hour: "2-digit", minute: "2-digit" });

const act = async (invoice: Invoice, request: () => Promise<Invoice>, fallback: string) => {
  busy.value = invoice.id;
  actionError.value = null;
  try {
    await request();
    await load();
  } catch (err: unknown) {
    actionError.value = apiErrorMessage(err, fallback);
  } finally {
    busy.value = null;
  }
};

const retry = (invoice: Invoice) =>
  act(invoice, () => invoiceApi.retryFiscal(invoice.id), "Nu am putut retrimite factura.");

const confirm = (invoice: Invoice) =>
  act(
    invoice,
    () => invoiceApi.confirmFiscal(invoice.id, confirmNumberFor(invoice)),
    "Nu am putut confirma numărul facturii."
  );

/** Issued, uncertain or under review: a fiscal document is behind it, corrected only in SmartBill. */
const hasFiscalDocument = (invoice: Invoice) =>
  invoice.fiscalStatus === "issued" ||
  invoice.fiscalStatus === "uncertain" ||
  invoice.fiscalStatus === "review";

const deleteOpen = ref(false);
const deleteTarget = ref<Invoice | null>(null);
const deleting = ref(false);

const askDelete = (invoice: Invoice) => {
  deleteTarget.value = invoice;
  deleteOpen.value = true;
};

const confirmDelete = async () => {
  const target = deleteTarget.value;
  if (!target) return;
  deleting.value = true;
  actionError.value = null;
  try {
    await invoiceApi.deleteInvoice(target.id);
    deleteOpen.value = false;
    deleteTarget.value = null;
    await load();
  } catch (err: unknown) {
    deleteOpen.value = false;
    actionError.value = apiErrorMessage(err, "Nu am putut șterge factura.");
  } finally {
    deleting.value = false;
  }
};

const draftsOpen = ref(false);
const confirmDeleteDrafts = async () => {
  deleting.value = true;
  actionError.value = null;
  try {
    const { kept } = await invoiceApi.deleteDrafts(month.value);
    if (kept === 0 && live.value && month.value >= FIRST_PLATFORM_MONTH) {
      await navigateTo(`/admin/invoices/emitere?luna=${month.value}`);
      return;
    }
    await load();
    if (kept === 0) success("Ciornele sunt șterse.");
    else {
      actionError.value = `${countOf(kept, "ciornă are plăți și a rămas", "ciorne au plăți și au rămas")}. Șterge întâi plățile.`;
    }
  } catch (err: unknown) {
    actionError.value = apiErrorMessage(err, "Nu am putut șterge ciornele.");
  } finally {
    draftsOpen.value = false;
    deleting.value = false;
  }
};

const visualisePDF = (invoiceId: number) => {
  // Navigate to PDF download or trigger download
  navigateTo(`/admin/invoices/${invoiceId}/pdf`);
};

/**
 * The month's invoices, with the two states the screen used to skip.
 *
 * There was no `catch` and no loading state, so a failed fetch left an empty list behind the
 * screen's own "no invoices for this month" — a sentence about billing that was not true, on a
 * page somebody opens to check whether a family was charged.
 */
const load = async () => {
  loading.value = true;
  loadError.value = null;
  try {
    // This month's invoices only: the whole history was 6.9 MB at three years, for about thirty
    // rows (review of 26 September 2026).
    await invoiceApi.fetchInvoices({ monthIssued: month.value });
    // Those still to send first. Sorted once, on load, so a card never moves under a finger.
    invoices.value = [...invoiceApi.getInvoices()].sort(
      (a, b) => Number(!!a.whatsappOpenedAt) - Number(!!b.whatsappOpenedAt)
    );
    // Beside the list, never instead of it: a queue status that could not be read leaves the
    // invoices on screen, each with its own state.
    fiscalQueue.value = await invoiceApi.fetchFiscalQueue(month.value).catch(() => null);
  } catch (err: unknown) {
    loadError.value = apiErrorMessage(err, "Nu am putut încărca facturile lunii.");
  } finally {
    loading.value = false;
  }
};

/**
 * While SmartBill is still numbering, the rows are read again quietly: same cards, same order, no
 * spinner. A failed read says nothing; the next one follows in fifteen seconds.
 */
const refreshNumbers = async () => {
  if (loading.value || !filteredInvoices.value.some(onItsWay)) return;
  try {
    await invoiceApi.fetchInvoices({ monthIssued: month.value });
    const fresh = new Map(invoiceApi.getInvoices().map((invoice) => [invoice.id, invoice]));
    invoices.value = invoices.value.map((invoice) => {
      const read = fresh.get(invoice.id);
      if (!read) return invoice;
      return { ...read, whatsappOpenedAt: read.whatsappOpenedAt ?? invoice.whatsappOpenedAt };
    });
    fiscalQueue.value = await invoiceApi.fetchFiscalQueue(month.value);
  } catch {
    // The list on screen is still true as of the last read.
  }
};

let timer: ReturnType<typeof setInterval> | undefined;
onMounted(() => {
  void load();
  timer = setInterval(() => void refreshNumbers(), 15_000);
});
onUnmounted(() => clearInterval(timer));
</script>
