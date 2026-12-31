<template>
  <AdminPage
    title="Extras bancar"
    subtitle="Încarci extrasul din George, iar plățile ajung singure pe facturi."
    width="xl"
  >
    <template #actions>
      <UButton icon="i-lucide-upload" class="min-h-11" :loading="importing" @click="pickFile">
        Încarcă extrasul
      </UButton>
      <!-- Out of the Tab order and the accessibility tree: the button above is how anyone reaches
           it. In both, it was a second stop right after the button, invisible and unindicated, and
           a second control a screen reader read out for the same act. -->
      <input
        ref="fileInput"
        type="file"
        accept=".csv,.txt,text/csv,text/plain,application/csv,application/vnd.ms-excel"
        class="sr-only"
        tabindex="-1"
        aria-hidden="true"
        @change="onFile"
      />
    </template>

    <AdminLoading v-if="loading" />

    <AdminError v-else-if="loadError" :message="loadError" @retry="load" />

    <template v-else>
      <!--
        E16/S8's first half: the bank statement. What comes from an account the platform knows, for
        the sum that is owed, is recorded at import; the rest waits here, with its proposal.
      -->
      <section aria-label="Încasările din extras" class="flex flex-col gap-4 mb-8">
        <div
          v-if="lastImport"
          class="rounded-lg border border-default p-4 text-sm bg-default"
          role="status"
        >
          <p class="text-base font-medium">
            {{ importHeadline(lastImport, linesPage?.counts.waiting ?? 0) }}
          </p>
          <p v-for="note in importNotes(lastImport)" :key="note" class="text-muted">{{ note }}</p>
          <ul v-if="lastImport.unreadable.length" class="text-warning mt-1">
            <li v-for="problem in lastImport.unreadable" :key="problem.row">
              Rândul {{ problem.row }} nu s-a putut citi:
              {{ describeUnreadableRow(problem.problem, problem.cell) }}.
            </li>
          </ul>
        </div>

        <div class="flex flex-wrap gap-2" role="group" aria-label="Ce linii se văd">
          <UButton
            v-for="option in STATES"
            :key="option"
            :color="state === option ? 'primary' : 'neutral'"
            :variant="state === option ? 'solid' : 'ghost'"
            class="min-h-11"
            :aria-pressed="state === option"
            @click="showState(option)"
          >
            {{ STATEMENT_LINE_STATE_LABELS[option] }}
            <template v-if="linesPage"> ({{ linesPage.counts[option] }})</template>
          </UButton>
        </div>

        <div
          v-if="linesPage && linesPage.sureCount > 0 && state === 'waiting'"
          class="flex flex-col gap-3 rounded-lg border border-default p-4 sm:flex-row sm:items-center sm:justify-between bg-default"
        >
          <p class="text-sm">
            {{
              linesPage.sureCount === 1
                ? "O plată se potrivește"
                : `${countOf(linesPage.sureCount, "plată", "plăți")} se potrivesc`
            }}
            cu o factură. Data viitoare, din același cont, se înregistrează fără să apeși.
          </p>
          <UButton
            icon="i-lucide-check-check"
            class="min-h-11 shrink-0"
            :loading="confirmingSure"
            @click="confirmSure"
          >
            Confirmă {{ linesPage.sureCount === 1 ? "plata" : `toate ${linesPage.sureCount}` }}
          </UButton>
        </div>

        <AdminLoading v-if="linesLoading" />
        <template v-else-if="linesPage">
          <AdminEmpty
            v-if="linesPage.lines.length === 0"
            icon="i-lucide-landmark"
            :title="EMPTY_TEXT[state]"
            :description="emptyHint"
          />
          <ul v-else class="space-y-2">
            <li
              v-for="line in visible"
              :key="line.id"
              class="flex flex-col gap-3 rounded-lg border border-muted p-4 sm:flex-row sm:items-center sm:justify-between bg-default"
            >
              <div class="min-w-0">
                <p class="flex flex-wrap items-baseline gap-x-2">
                  <span class="text-lg font-bold tabular-nums">{{ formatLei(line.amount) }}</span>
                  <span class="font-medium">{{ line.counterparty ?? "Plătitor necunoscut" }}</span>
                  <span class="text-sm text-muted">{{ formatDateKey(line.bookedOn) }}</span>
                </p>
                <p v-if="line.description" class="text-sm text-muted break-words">
                  {{ line.description }}
                </p>

                <p v-if="line.state === 'matched' && line.payment" class="mt-1 text-sm">
                  {{ line.payment.familyName }} · {{ formatMonth(line.payment.monthIssued) }}
                  <UBadge v-if="line.automatic" color="success" variant="subtle">
                    înregistrată singură
                  </UBadge>
                </p>
                <p v-else-if="line.state === 'ignored'" class="mt-1 text-sm text-muted">
                  {{ IGNORED_REASON_LABELS[line.ignoredReason ?? "line"] }}
                </p>
                <template v-else>
                  <!-- A payment reversed or marked as never arrived is no longer money, so its line
                       is back to be decided — and says why it is here again (QA of 26 September
                       2026). -->
                  <p v-if="line.payment" class="mt-1 text-sm text-warning">
                    Plata pentru {{ line.payment.familyName }},
                    {{ formatMonth(line.payment.monthIssued) }}, a fost
                    {{ line.payment.status === "failed" ? "marcată ca neintrată" : "anulată" }}.
                  </p>
                  <template v-if="line.suggestion">
                    <p class="mt-1 text-sm">
                      <span class="font-medium">{{ line.suggestion.familyName }}</span> ·
                      {{ formatMonth(line.suggestion.monthIssued) }} · mai are de plată
                      {{ formatLei(line.suggestion.outstanding) }}
                      <span class="text-muted">
                        ({{ MATCH_CONFIDENCE_LABELS[line.suggestion.confidence] }})
                      </span>
                    </p>
                    <p v-if="line.suggestion.alreadyTyped" class="text-sm text-warning">
                      Ai trecut deja de mână un transfer de aceeași sumă. Dacă e același, pune linia
                      deoparte.
                    </p>
                    <p
                      v-else-if="line.suggestion.coveredByEarlierLines"
                      class="text-sm text-warning"
                    >
                      Altă plată de aici acoperă deja factura. Poate a plătit de două ori.
                    </p>
                    <p v-else-if="line.suggestion.overpays" class="text-sm text-warning">
                      A plătit mai mult decât mai avea de plată.
                    </p>
                  </template>
                  <p v-else class="mt-1 text-sm text-muted">Nu știu a cui e. Alege tu factura.</p>
                </template>
              </div>

              <div class="flex shrink-0 flex-wrap items-center gap-2">
                <UButton
                  v-if="line.state === 'waiting' && line.suggestion"
                  icon="i-lucide-check"
                  class="min-h-11"
                  :loading="busyLine === line.id"
                  :aria-label="`Confirmă: ${line.suggestion.familyName}, ${formatLei(line.amount)}, ${formatDateKey(line.bookedOn)}`"
                  @click="match(line, line.suggestion.invoiceId)"
                >
                  Confirmă
                </UButton>
                <UButton
                  v-else-if="line.state === 'waiting'"
                  icon="i-lucide-file-search"
                  class="min-h-11"
                  :aria-label="`Alege factura pentru ${nameOf(line)}`"
                  @click="askPick(line)"
                >
                  Alege factura
                </UButton>
                <UDropdownMenu :items="lineActions(line)">
                  <UButton
                    icon="i-lucide-ellipsis"
                    color="neutral"
                    variant="ghost"
                    class="min-h-11 min-w-11 justify-center"
                    :aria-label="`Mai multe pentru ${nameOf(line)}`"
                  />
                </UDropdownMenu>
              </div>
            </li>
          </ul>
          <UButton
            v-if="hidden > 0"
            color="neutral"
            variant="outline"
            class="min-h-11 self-start"
            @click="more"
          >
            Arată încă {{ Math.min(hidden, step) }}
          </UButton>
        </template>
      </section>

      <!--
        E16/S8's second half: "divergențele dintre sisteme apar într-un raport, nu într-o surpriză
        la finalul lunii". SmartBill's side is what was read last, a day apart at most; the verdict
        is made now, against the payments as they stand.
      -->
      <AdminAdvanced
        v-if="report"
        v-model:open="smartBillOpen"
        label="Verificare cu SmartBill"
        :hint="
          report.mode !== 'live'
            ? 'Pornește când facturile pleacă oficial'
            : report.rows.length
              ? `${countOf(report.rows.length, 'factură nu se potrivește', 'facturi nu se potrivesc')}`
              : 'Nicio diferență'
        "
      >
        <div class="flex flex-col gap-4">
          <UButton
            color="secondary"
            variant="subtle"
            icon="i-lucide-refresh-cw"
            class="min-h-11"
            :loading="refreshing"
            :disabled="report.mode !== 'live'"
            @click="refresh"
          >
            Recitește toate facturile
          </UButton>

          <div class="text-sm text-muted" role="status">
            <p v-if="report.mode !== 'live'">
              Raportul citește SmartBill doar când platforma emite facturi fiscale (modul „live”);
              acum nu se citește nimic.
            </p>
            <template v-else>
              <p>
                {{ countOf(report.issued, "factură emisă", "facturi emise") }} în SmartBill<template
                  v-if="report.unchecked"
                >
                  · {{ report.unchecked }} încă necitite de la ultima schimbare</template
                ><template v-if="report.oldestCheckAt">
                  · cea mai veche citire: {{ formatStamp(report.oldestCheckAt) }}</template
                >.
              </p>
              <p v-if="report.missing.length" class="text-error">
                Lipsesc setările {{ report.missing.join(", ") }} — nu se citește nimic din
                SmartBill.
              </p>
              <p v-if="report.lockedUntil" class="text-warning">
                SmartBill a blocat temporar accesul pentru prea multe cereri; citirile reiau după
                {{ formatStamp(report.lockedUntil) }}.
              </p>
            </template>
          </div>

          <AdminTable
            :rows="report.rows"
            :columns="divergenceColumns"
            empty-icon="i-lucide-scale"
            empty-text="Nicio divergență."
            empty-description="Facturile citite din SmartBill spun același lucru ca platforma."
          >
            <template #reasons-cell="{ row }">
              <ul class="flex flex-col gap-1 whitespace-normal max-w-md">
                <li v-for="reason in row.original.reasons" :key="reason" class="text-sm">
                  {{ DIVERGENCE_REASON_LABELS[reason] }}
                </li>
              </ul>
            </template>
          </AdminTable>
        </div>
      </AdminAdvanced>
    </template>

    <AdminConfirmModal
      v-model:open="pickOpen"
      title="Pe ce factură intră încasarea?"
      confirm-label="Înregistrează plata"
      :loading="matching"
      @confirm="confirmPick"
    >
      <template #body>
        <p v-if="pickTarget" class="text-sm mb-4">
          {{ formatLei(pickTarget.amount) }} din {{ formatDateKey(pickTarget.bookedOn) }} —
          {{ pickTarget.counterparty ?? pickTarget.description }}
        </p>
        <UFormField label="Factura" name="invoiceId" required>
          <AdminLoading v-if="openLoading" label="Se încarcă facturile cu rest de plată…" />
          <USelectMenu
            v-else
            v-model="pickInvoiceId"
            :items="openItems"
            value-key="id"
            placeholder="Caută după familie"
            class="w-full"
            aria-label="Factura pe care intră încasarea"
          />
        </UFormField>
        <p class="text-sm text-muted mt-3">
          Se înregistrează ca transfer bancar, cu data din extras, și pleacă spre SmartBill ca orice
          altă încasare.
          {{
            familyMail.emailed
              ? "Familia primește confirmarea pe email."
              : "Familia nu primește confirmare pe email."
          }}
        </p>
        <p v-if="pickError" class="text-sm text-error mt-2" role="alert">{{ pickError }}</p>
      </template>
    </AdminConfirmModal>
    <AdminConfirmModal
      v-model:open="overpayOpen"
      title="A plătit mai mult"
      confirm-label="Înregistrează totuși"
      danger
      :loading="overpay !== null && busyLine === overpay.line.id"
      @confirm="overpay && match(overpay.line, overpay.invoiceId, true)"
    >
      <template #body>
        <p>
          Suma e mai mare decât mai are de plată factura. Înregistrată așa, restul rămâne plătit în
          plus pe factura asta.
        </p>
        <p class="mt-2">
          Dacă a plătit două luni odată, apasă Renunță, pune linia deoparte și trece câte o plată pe
          fiecare lună din „De încasat”. Dacă banii sunt trecuți deja, doar pune linia deoparte.
        </p>
      </template>
    </AdminConfirmModal>
    <AdminConfirmModal
      v-model:open="accountOpen"
      title="Pui deoparte tot contul?"
      confirm-label="Pune deoparte"
      :loading="settingAccountAside"
      @confirm="confirmAccount"
    >
      <template #body>
        <p v-if="accountTarget">
          Tot ce vine din contul lui {{ accountTarget.counterparty ?? "acest plătitor" }} nu mai
          apare la decis, nici în extrasele viitoare. E pentru banii care nu sunt de la părinți. Îl
          readuci oricând din „Puse deoparte”.
        </p>
      </template>
    </AdminConfirmModal>
    <AdminConfirmModal
      v-model:open="undoOpen"
      title="Anulezi plata?"
      confirm-label="Anulează plata"
      danger
      :loading="undoing"
      @confirm="confirmUndo"
    >
      <template #body>
        <p v-if="undoTarget?.payment">
          Factura familiei {{ undoTarget.payment.familyName }} pe
          {{ formatMonth(undoTarget.payment.monthIssued) }} rămâne de plată, iar linia se întoarce
          la „De decis”, unde alegi altă factură. Dacă plata ajunsese în SmartBill, șterge încasarea
          și de acolo.
        </p>
      </template>
    </AdminConfirmModal>
  </AdminPage>
</template>

<script setup lang="ts">
import { useFamilyMailStore } from "~/stores/familyMailStore";
import { countOf } from "~/composables/useRomanianCount";
import type { DropdownMenuItem } from "@nuxt/ui";
import type { AdminTableColumn } from "~/types/admin-ui.types";
import type { ArrearsRow } from "~/types/arrears.types";
import { apiErrorCode, apiErrorMessage } from "~/composables/useApiError";
import { useNotifications } from "~/composables/useNotifications";
import { formatDateKey, formatLei, formatMonth } from "~/composables/useAdminFormat";
import { useReconciliationApi } from "~/composables/api/useReconciliationApi";
import { useInvoiceApi } from "~/composables/api/useInvoiceApi";
import { usePaymentsApi } from "~/composables/api/usePaymentsApi";
import { useListWindow } from "~/composables/useListWindow";
import { importHeadline, importNotes } from "~/composables/useStatementSummary";
import { readStatementFile } from "~/composables/useStatementFile";
import {
  DIVERGENCE_REASON_LABELS,
  IGNORED_REASON_LABELS,
  MATCH_CONFIDENCE_LABELS,
  STATEMENT_LINE_STATE_LABELS,
  describeUnreadableRow,
  type FiscalDivergenceReport,
  type FiscalDivergenceRow,
  type StatementImportResult,
  type StatementLineState,
  type StatementLinesPage,
  type StatementLineView,
} from "~/types/reconciliation.types";

/**
 * Reconciliation — E16/S8.
 *
 * The platform keeps the school's record of what was billed and received; the bank and SmartBill
 * each keep one of their own. This screen is where they are held against each other, so a
 * difference is seen here, by somebody who can act on it, rather than at the accountant's desk at
 * the end of the month.
 */
definePageMeta({
  layout: "dashboard" as any,
  middleware: "admin-check" as any,
  title: "Extras bancar",
});

const familyMail = useFamilyMailStore();

const reconciliation = useReconciliationApi();
const invoiceApi = useInvoiceApi();
const paymentsApi = usePaymentsApi();
const { success, error } = useNotifications();

const STATES: StatementLineState[] = ["waiting", "matched", "ignored"];
const EMPTY_TEXT: Record<StatementLineState, string> = {
  waiting: "Nicio încasare de decis.",
  matched: "Nicio încasare înregistrată din extras încă.",
  ignored: "Nimic pus deoparte.",
};

const emptyHint = computed(() => {
  if (state.value !== "waiting") return undefined;
  const through = linesPage.value?.through;
  return through
    ? `Extrasele încărcate ajung până pe ${formatDateKey(through)}.`
    : "Descarcă tranzacțiile din George ca fișier CSV și apasă „Încarcă extrasul”.";
});

/** A statement is about 90 KB for a month of a school; past that, the API refuses it. */
const MAX_STATEMENT_CHARS = 90_000;

const report = ref<FiscalDivergenceReport | null>(null);
const linesPage = ref<StatementLinesPage | null>(null);
const state = ref<StatementLineState>("waiting");
const lastImport = ref<StatementImportResult | null>(null);

const loading = ref(true);
const loadError = ref<string | null>(null);
const linesLoading = ref(false);
const refreshing = ref(false);
const importing = ref(false);
const confirmingSure = ref(false);

const load = async () => {
  loading.value = true;
  loadError.value = null;
  try {
    linesPage.value = await reconciliation.fetchLines(state.value);
  } catch (err: unknown) {
    loadError.value = apiErrorMessage(err, "Nu am putut încărca reconcilierea.");
  } finally {
    loading.value = false;
  }
};

/** SmartBill's half sits behind a fold: when it does not load, the statement still works without it. */
const loadReport = async () => {
  try {
    report.value = await reconciliation.fetchDivergences();
  } catch (err: unknown) {
    error(apiErrorMessage(err, "Nu am putut încărca verificarea cu SmartBill"));
  }
};

onMounted(() => Promise.all([load(), loadReport()]));

/** `quiet` keeps the list on screen: after a press, the office goes on from the line it was at. */
const loadLines = async (quiet = false) => {
  linesLoading.value = !quiet;
  try {
    linesPage.value = await reconciliation.fetchLines(state.value);
  } catch (err: unknown) {
    error(apiErrorMessage(err, "Nu am putut încărca liniile extrasului"));
  } finally {
    linesLoading.value = false;
  }
};

const showState = async (next: StatementLineState) => {
  state.value = next;
  await loadLines();
};

const fileInput = ref<HTMLInputElement | null>(null);
const pickFile = () => fileInput.value?.click();

/** Read in the browser, sent as text: the server parses, so there is one reader of the format. */
const onFile = async (event: Event) => {
  const input = event.target as HTMLInputElement;
  const file = input.files?.[0];
  input.value = "";
  if (!file) return;
  // A summary left from the previous file would read as this file's (QA of 26 September 2026).
  lastImport.value = null;
  const content = await readStatementFile(file);
  if (content.length > MAX_STATEMENT_CHARS) {
    error("Extrasul e prea mare pentru un singur import — exportă-l o lună o dată.");
    return;
  }
  importing.value = true;
  try {
    lastImport.value = await reconciliation.importStatement(content);
    state.value = "waiting";
    await loadLines();
  } catch (err: unknown) {
    error(apiErrorMessage(err, "Nu am putut citi extrasul"));
  } finally {
    importing.value = false;
  }
};

const confirmSure = async () => {
  confirmingSure.value = true;
  try {
    const { confirmed, failed } = await reconciliation.confirmSuggested();
    const recorded = countOf(confirmed, "încasare înregistrată", "încasări înregistrate");
    if (failed)
      error(
        `${recorded}; ${
          failed === 1
            ? "una n-a putut fi — rămâne de decis"
            : `${failed} n-au putut fi — rămân de decis`
        }.`
      );
    else success(recorded);
    lastImport.value = null;
    await loadLines(true);
  } catch (err: unknown) {
    error(apiErrorMessage(err, "Nu am putut confirma potrivirile"));
  } finally {
    confirmingSure.value = false;
  }
};

const nameOf = (line: StatementLineView) =>
  `${line.counterparty ?? "plătitor necunoscut"}, ${formatLei(line.amount)}, ${formatDateKey(line.bookedOn)}`;

const lineActions = (line: StatementLineView): DropdownMenuItem[] => {
  if (line.state === "ignored") {
    return [{ label: "Readu la decis", icon: "i-lucide-undo-2", onSelect: () => reopen(line) }];
  }
  if (line.state === "matched") {
    return [
      {
        label: "Anulează plata",
        icon: "i-lucide-undo-2",
        onSelect: () => {
          undoTarget.value = line;
          undoOpen.value = true;
        },
      },
    ];
  }
  const items: DropdownMenuItem[] = [];
  if (line.suggestion) {
    items.push({
      label: "Alege altă factură",
      icon: "i-lucide-file-search",
      onSelect: () => askPick(line),
    });
  }
  items.push({
    label: "Pune deoparte",
    icon: "i-lucide-archive",
    onSelect: () => ignore(line),
  });
  if (line.canSetAccountAside) {
    items.push({
      label: "Pune deoparte tot din contul ăsta",
      icon: "i-lucide-archive-x",
      onSelect: () => {
        accountTarget.value = line;
        accountOpen.value = true;
      },
    });
  }
  return items;
};

/** What the one press records comes first, right under its button; the rest as the bank lists it. */
const lines = computed(() => {
  const all = linesPage.value?.lines ?? [];
  return [
    ...all.filter((line) => line.suggestion?.sure),
    ...all.filter((line) => !line.suggestion?.sure),
  ];
});
const { visible, hidden, more, step } = useListWindow(lines);

const smartBillOpen = ref(false);

/** A match undone is its payment reversed: the row stays as a trace, and the account is asked again. */
const undoTarget = ref<StatementLineView | null>(null);
const undoOpen = ref(false);
const undoing = ref(false);

const confirmUndo = async () => {
  const payment = undoTarget.value?.payment;
  const lineId = undoTarget.value?.id;
  if (!payment) return;
  undoing.value = true;
  try {
    await paymentsApi.updatePayment(payment.id, { status: "reversed" });
    undoOpen.value = false;
    success("Plată anulată");
    // Undone because it sat on the wrong invoice, nearly always: the next thing wanted is the right one.
    state.value = "waiting";
    await loadLines(true);
    const line = linesPage.value?.lines.find((row) => row.id === lineId);
    if (line) await askPick(line);
  } catch (err: unknown) {
    error(apiErrorMessage(err, "Nu am putut anula plata"));
  } finally {
    undoing.value = false;
  }
};

/**
 * A proposal can be older than the invoice's last payment: the page is opened, the office takes the
 * same month in cash at the desk, and the proposal still says "rest 350". The server refuses a line
 * that pays more than is owed (QA of 26 September 2026); the office can still record it on purpose —
 * two real payments, one to be given back — after saying so here.
 */
const overpay = ref<{ line: StatementLineView; invoiceId: number } | null>(null);
const overpayOpen = ref(false);
const busyLine = ref<number | null>(null);

const match = async (line: StatementLineView, invoiceId: number, acceptOverpayment = false) => {
  busyLine.value = line.id;
  try {
    await reconciliation.matchLine(line.id, invoiceId, acceptOverpayment);
    overpayOpen.value = false;
    success("Plată înregistrată");
    await loadLines(true);
  } catch (err: unknown) {
    if (!acceptOverpayment && apiErrorCode(err) === "STATEMENT_LINE_EXCEEDS_REMAINDER") {
      overpay.value = { line, invoiceId };
      overpayOpen.value = true;
      await loadLines(true);
      return;
    }
    error(apiErrorMessage(err, "Nu am putut înregistra încasarea"));
  } finally {
    busyLine.value = null;
  }
};

const ignore = async (line: StatementLineView, wholeAccount = false) => {
  try {
    await reconciliation.ignoreLine(line.id, wholeAccount);
    success(wholeAccount ? "Cont pus deoparte" : "Linie pusă deoparte");
    await loadLines(true);
  } catch (err: unknown) {
    error(apiErrorMessage(err, "Nu am putut pune linia deoparte"));
  }
};

const accountTarget = ref<StatementLineView | null>(null);
const accountOpen = ref(false);
const settingAccountAside = ref(false);

const confirmAccount = async () => {
  if (!accountTarget.value) return;
  settingAccountAside.value = true;
  await ignore(accountTarget.value, true);
  settingAccountAside.value = false;
  accountOpen.value = false;
};

const reopen = async (line: StatementLineView) => {
  try {
    await reconciliation.reopenLine(line.id);
    await loadLines(true);
  } catch (err: unknown) {
    error(apiErrorMessage(err, "Nu am putut readuce linia"));
  }
};

/**
 * "Alege factura" — the queue's human half. The list is the arrears list, the one definition of an
 * invoice that still owes something, so a line cannot be put on an invoice that is already paid.
 */
const pickOpen = ref(false);
const pickTarget = ref<StatementLineView | null>(null);
const pickInvoiceId = ref<number | undefined>(undefined);
const pickError = ref<string | null>(null);
const matching = ref(false);
const openLoading = ref(false);
const openInvoices = ref<ArrearsRow[]>([]);

/** The invoices this sum settles come first: the right one is nearly always among them. */
const openItems = computed(() => {
  const amount = pickTarget.value?.amount ?? 0;
  const settles = (row: ArrearsRow) => Math.abs(row.outstanding - amount) < 1;
  return [
    ...openInvoices.value.filter(settles),
    ...openInvoices.value.filter((row) => !settles(row)),
  ].map((row) => ({
    id: row.invoiceId,
    label: `${row.parentName} · ${formatMonth(row.monthIssued)} · rest ${formatLei(row.outstanding)}`,
  }));
});

const askPick = async (line: StatementLineView) => {
  pickTarget.value = line;
  // After an undo the proposal is the match just undone: offered again, it would be pressed again.
  pickInvoiceId.value = line.payment ? undefined : line.suggestion?.invoiceId;
  pickError.value = null;
  pickOpen.value = true;
  openLoading.value = true;
  try {
    openInvoices.value = await invoiceApi.fetchArrears();
  } catch (err: unknown) {
    pickError.value = apiErrorMessage(err, "Nu am putut încărca facturile cu rest de plată.");
  } finally {
    openLoading.value = false;
  }
};

const confirmPick = async () => {
  const line = pickTarget.value;
  if (!line || !pickInvoiceId.value) {
    pickError.value = "Alege factura pe care intră încasarea.";
    return;
  }
  matching.value = true;
  pickError.value = null;
  try {
    await reconciliation.matchLine(line.id, pickInvoiceId.value);
    pickOpen.value = false;
    success("Plată înregistrată");
    await loadLines(true);
  } catch (err: unknown) {
    if (apiErrorCode(err) === "STATEMENT_LINE_EXCEEDS_REMAINDER") {
      pickOpen.value = false;
      overpay.value = { line, invoiceId: pickInvoiceId.value };
      overpayOpen.value = true;
      return;
    }
    pickError.value = apiErrorMessage(err, "Nu am putut înregistra încasarea");
  } finally {
    matching.value = false;
  }
};

/** Nothing is read in the request: the invoices become due and the background passes read them. */
const refresh = async () => {
  refreshing.value = true;
  try {
    const { due } = await reconciliation.refreshDivergences();
    success(
      due === 1
        ? "O factură se recitește din SmartBill în următoarele minute"
        : `${countOf(due, "factură", "facturi")} se recitesc din SmartBill în următoarele minute`
    );
    report.value = await reconciliation.fetchDivergences();
  } catch (err: unknown) {
    error(apiErrorMessage(err, "Nu am putut cere recitirea"));
  } finally {
    refreshing.value = false;
  }
};

const formatStamp = (iso: string) =>
  new Date(iso).toLocaleString("ro-RO", {
    day: "numeric",
    month: "long",
    hour: "2-digit",
    minute: "2-digit",
  });

const divergenceColumns: AdminTableColumn<FiscalDivergenceRow>[] = [
  {
    key: "invoice",
    label: "Factura",
    accessor: (row) =>
      `${row.fiscalSeries ?? ""} ${row.fiscalNumber ?? ""}`.trim() +
      ` · ${formatMonth(row.monthIssued)}`,
  },
  { key: "familyName", label: "Familia" },
  {
    key: "platform",
    label: "Platforma",
    accessor: (row) => `${formatLei(row.amount)} · încasat ${formatLei(row.platformPaid)}`,
  },
  {
    key: "smartbill",
    label: "SmartBill",
    accessor: (row) =>
      row.smartbillTotal === null
        ? "—"
        : `${formatLei(row.smartbillTotal)} · încasat ${formatLei(row.smartbillPaid ?? 0)}`,
  },
  // Drawn by the `#reasons-cell` slot: one sentence per reason, each saying where it is fixed.
  { key: "reasons", label: "Ce nu se potrivește" },
  { key: "checkedAt", label: "Citită", accessor: (row) => formatStamp(row.checkedAt) },
];
</script>
