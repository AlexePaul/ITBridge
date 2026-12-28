<template>
  <AdminPage :title="`Facturile pe ${monthLabel}`" back-to="/admin/invoices">
    <template #actions>
      <UFormField label="Luna">
        <UInput v-model="monthIssued" type="month" class="w-44" @change="load()" />
      </UFormField>
    </template>

    <UCard v-if="loadError" class="border border-error" variant="subtle">
      <p class="font-medium">{{ loadError }}</p>
    </UCard>

    <div v-else-if="loading" class="py-12 text-center text-muted">Se încarcă…</div>

    <template v-else-if="worksheet">
      <AdminSmartBillClients v-if="!worksheet.issuedElsewhere" />
      <p v-if="!worksheet.issuedElsewhere" class="text-sm text-muted">
        Săptămânile
        <strong>{{ formatDateKey(worksheet.from) }} – {{ formatDateKey(worksheet.to) }}</strong
        ><template v-if="!worksheet.estimated">, numărate din prezențe</template>. Apasă pe un copil
        ca să vezi zilele.
      </p>

      <!--
        E15 S9: a month is issued once taught. The button stayed live on the month in progress, and
        one press recorded every family's month as 0 lei, frozen for good (QA of 26 September 2026).
        The server refuses it too; this says why before anybody presses.
      -->
      <UAlert
        v-if="worksheet.issuedElsewhere"
        color="info"
        variant="subtle"
        icon="i-lucide-file-check"
        title="Luna asta e facturată deja în SmartBill"
        description="Facturile de dinainte de ianuarie 2027 sunt emise de mână. Aici nu mai ai ce emite pe ea."
      />
      <UAlert
        v-else-if="!worksheet.issuable"
        color="info"
        variant="subtle"
        icon="i-lucide-calendar-clock"
        :title="worksheet.estimated ? 'Estimare, nu factură' : 'Luna nu s-a terminat încă'"
        :description="notTaughtYet"
      />

      <!--
        First, and loud: a session with no register is not a gap in the paperwork, it is an hour
        nobody is being billed for — 87,50 lei of every child in the group. The fix is the register,
        which can still be taken, or a cancellation, which is the explicit way to say the hour did
        not happen. The per-child correction below is for the number, not for the register.
        Only classes that have started are here: one still ahead has no register because it has not
        happened, and the server counts it apart (`notYetHeld`, QA of 27 September 2026).
      -->
      <UCard
        v-if="worksheet.unmarked.length > 0 && !worksheet.issuedElsewhere"
        class="border border-warning"
        variant="subtle"
      >
        <div class="flex items-start gap-3">
          <UIcon name="i-lucide-triangle-alert" class="text-warning text-xl shrink-0 mt-0.5" />
          <div class="space-y-2 min-w-0">
            <p class="font-semibold">
              {{ countOf(worksheet.unmarked.length, "oră fără prezență", "ore fără prezență") }}:
              {{
                worksheet.estimated
                  ? "sunt în estimare, dar pe factură nu intră"
                  : "nu se facturează nimănui"
              }}
            </p>
            <ul class="text-sm space-y-1">
              <li v-for="row in worksheet.unmarked" :key="row.sessionId">
                <NuxtLink
                  :to="registerLink(row.sessionId, row.date)"
                  class="inline-flex min-h-11 items-center underline"
                >
                  {{ row.groupName }}, {{ classMoment(row.date, row.startTime) }}
                </NuxtLink>
              </li>
            </ul>
            <p class="text-sm text-muted">
              Apasă pe oră și fă prezența, sau spune acolo că ora nu s-a ținut.
            </p>
          </div>
        </div>
      </UCard>

      <UCard v-if="worksheet.families.length === 0 && !worksheet.issuedElsewhere" variant="subtle">
        <div class="py-8 text-center space-y-2">
          <UIcon name="i-lucide-inbox" class="text-3xl text-muted" />
          <p class="font-medium">Nicio familie de facturat.</p>
          <p class="text-muted text-sm">
            Aici apar familiile cu un copil înscris — nu la probă — în vreo zi a lunii.
          </p>
        </div>
      </UCard>

      <template v-else-if="!worksheet.issuedElsewhere">
        <!-- The rehearsal's drafts: not issued, and the month cannot be until they are gone. -->
        <UCard v-if="draftCount > 0" class="border border-warning" variant="subtle">
          <p class="font-semibold">
            {{ countOf(draftCount, "familie are", "familii au") }} doar o ciornă, nu factură
          </p>
          <p class="mt-1 text-sm text-muted">
            Șterge ciornele, apoi emite luna. Sumele puse de tine rămân.
          </p>
          <UButton class="mt-3 min-h-11" :to="`/admin/invoices/${monthIssued}`">
            Vezi ciornele
          </UButton>
        </UCard>

        <!-- The sums agreed on earlier and not set for this month: one press for all of them. -->
        <UCard v-if="missingSums.length > 0" class="border border-warning" variant="subtle">
          <p class="font-semibold">
            {{ countOf(missingSums.length, "familie avea", "familii aveau") }} altă sumă
          </p>
          <ul class="mt-1 text-sm">
            <li v-for="row in missingSums" :key="row.parentId">
              {{ row.parentName }}: {{ formatLei(row.lastCustom!.amount) }} în
              {{ monthName(row.lastCustom!.month) }}, acum {{ formatLei(row.amount) }}
            </li>
          </ul>
          <UButton class="mt-3 min-h-11" :loading="amountBusy" @click="putLastSums">
            Pune și luna asta
          </UButton>
        </UCard>

        <!--
          A tree, not a table: the invoice is per family and the sessions are per child, so the two
          levels have to be visible at once. Flattening it would hide which children share a bill,
          which is exactly what the sibling rate depends on.
        -->
        <template v-for="family in families" :key="family.parentId">
          <h2
            v-if="groupHeadingFor(family)"
            class="text-sm font-semibold text-muted uppercase tracking-wide pt-2"
          >
            {{ groupHeadingFor(family) }}
          </h2>

          <UCard>
            <!-- Wraps at phone width: the amounts block used to be clipped by the card (QA of
                 26 September 2026, 390 px). -->
            <div class="flex flex-wrap items-start justify-between gap-x-4 gap-y-2 mb-3">
              <div class="min-w-0">
                <p class="font-semibold text-lg">{{ family.parentName }}</p>
              </div>
              <div class="text-right shrink-0">
                <template v-if="family.alreadyInvoiced">
                  <UBadge v-if="family.draft" color="warning" variant="subtle">Doar ciornă</UBadge>
                  <UBadge v-else color="neutral" variant="subtle">Deja facturat</UBadge>
                  <p
                    v-if="family.invoicedAmount !== null"
                    class="font-bold text-lg tabular-nums mt-1"
                  >
                    {{ formatLei(family.invoicedAmount) }}
                  </p>
                  <!-- A register marked after the month was issued: the invoice keeps its sum, and
                       the office should see that the registers now say otherwise. -->
                  <p
                    v-if="family.invoicedAmount !== null && family.invoicedAmount !== family.amount"
                    class="text-xs text-muted mt-1 max-w-48"
                  >
                    Prezențele de acum ar da {{ formatLei(family.amount) }}.
                  </p>
                </template>
                <template v-else-if="family.amount === 0">
                  <UBadge color="info" variant="subtle">Fără plată</UBadge>
                  <p class="text-xs text-muted mt-1">se consemnează, fără factură</p>
                </template>
                <template v-else>
                  <p v-if="worksheet.estimated" class="text-xs text-muted">estimat</p>
                  <p class="font-bold text-lg tabular-nums">{{ formatLei(family.amount) }}</p>
                  <p
                    v-if="family.discounts.length > 0 && family.customAmount === null"
                    class="text-xs text-muted tabular-nums mt-1"
                  >
                    din {{ formatLei(family.listAmount) }}, după reduceri
                  </p>
                </template>
              </div>
            </div>

            <div class="space-y-2 pl-4 border-l-2 border-muted">
              <div v-for="child in family.children" :key="child.childId">
                <!-- One line per child, and it opens: the days behind the number, and the correction.
                     Every number used to stand twice on every card, open or not. -->
                <button
                  type="button"
                  class="flex min-h-11 w-full items-center gap-2 text-left"
                  :aria-expanded="isOpen(child.childId)"
                  @click="toggle(child.childId)"
                >
                  <UIcon
                    :name="
                      isOpen(child.childId) ? 'i-lucide-chevron-down' : 'i-lucide-chevron-right'
                    "
                    class="shrink-0 text-muted"
                  />
                  <span class="min-w-0 flex-1">
                    <span class="block truncate">{{ child.childName }}</span>
                    <span v-if="groupNoteFor(family, child)" class="block text-sm text-muted">
                      {{ groupNoteFor(family, child) }}
                    </span>
                  </span>
                  <span class="shrink-0 text-right text-sm tabular-nums">
                    <span :class="child.sessions === 0 ? 'text-warning' : ''">
                      {{ countOf(child.sessions, "oră", "ore") }}
                    </span>
                    <span
                      v-if="!family.alreadyInvoiced && child.sessions > 0"
                      class="block text-muted"
                    >
                      {{ formatLei(lineTotal(family, child.childId)) }}
                    </span>
                  </span>
                </button>

                <!-- A correction on file says so, and carries its reason — editable until issued. -->
                <div
                  v-if="child.override"
                  class="mt-1 flex flex-col sm:flex-row sm:items-center gap-2 text-sm"
                >
                  <UBadge color="warning" variant="subtle" size="sm" class="shrink-0">
                    corectat din {{ child.counted }}
                  </UBadge>
                  <UInput
                    class="flex-1"
                    size="sm"
                    placeholder="motiv (opțional)"
                    maxlength="500"
                    :model-value="reasonFor(child)"
                    :disabled="family.alreadyInvoiced || saving.has(child.childId)"
                    @update:model-value="(value) => (reasons[child.childId] = String(value))"
                    @blur="commitReason(child)"
                    @keydown.enter.prevent="commitReason(child)"
                  />
                </div>

                <!--
                  The unfolding: each held session of the child's group, with the reason it did or
                  did not count. A vacation session the child skipped shows as not counted — that is
                  the one case where presence changes the money, and it should be visible here.
                -->
                <ul
                  v-if="isOpen(child.childId)"
                  class="mt-2 ml-2 text-sm space-y-1 border-l pl-3 border-muted"
                >
                  <li
                    v-for="line in child.lines"
                    :key="line.sessionId"
                    class="flex items-center gap-2 tabular-nums"
                    :class="line.counted ? '' : 'text-muted line-through'"
                  >
                    <span>{{ formatDateKey(line.date) }}</span>
                    <span v-if="line.groupName !== child.groupName" class="text-muted">
                      {{ line.groupName }}
                    </span>
                    <UBadge v-if="line.isVacation" color="warning" variant="subtle" size="sm">
                      vacanță
                    </UBadge>
                    <span class="text-muted">
                      <template v-if="line.planned">în orar</template>
                      <template v-else-if="line.present === true">prezent</template>
                      <template v-else-if="line.present === false">absent</template>
                      <template v-else>nemarcat</template>
                      <template v-if="line.isVacation && !line.counted"> — nu se taxează</template>
                    </span>
                  </li>
                </ul>
                <!--
                  The one number that still enters by hand. Typing something else records a
                  correction for this child and month, typing the count back clears it. Saved on
                  blur or Enter, then the sheet reloads so the family total is the server's.
                -->
                <label
                  v-if="isOpen(child.childId) && !family.alreadyInvoiced && !worksheet.estimated"
                  class="mt-2 ml-2 flex items-center gap-2 text-sm text-muted"
                >
                  Se facturează
                  <UInput
                    type="number"
                    min="0"
                    step="1"
                    class="w-20"
                    :model-value="String(draftFor(child))"
                    :disabled="saving.has(child.childId)"
                    :color="child.override ? 'warning' : undefined"
                    :aria-label="`Ore facturate pentru ${child.childName}`"
                    @update:model-value="(value) => (drafts[child.childId] = value)"
                    @blur="commit(family, child)"
                    @keydown.enter.prevent="commit(family, child)"
                  />
                  {{ nounFor(child.sessions, "oră", "ore") }}
                </label>
              </div>
            </div>

            <!-- „Altă sumă": a few families agreed on their own, and it is typed here, month by month.
                 It replaces the calculation above, so that is what it says next to it. -->
            <div v-if="!family.alreadyInvoiced && !worksheet.issuedElsewhere" class="mt-3 pl-4">
              <form
                v-if="editingAmount === family.parentId"
                class="flex flex-wrap items-center gap-2"
                @submit.prevent="saveAmount(family)"
              >
                <UInput
                  v-model="amountDraft"
                  type="number"
                  min="0"
                  step="0.01"
                  inputmode="decimal"
                  autofocus
                  class="w-32"
                  :aria-label="`Suma pe factură pentru ${family.parentName}, în lei`"
                />
                <span class="text-sm text-muted">lei</span>
                <UButton type="submit" class="min-h-11" :loading="amountBusy">Salvează</UButton>
                <UButton
                  color="neutral"
                  variant="ghost"
                  class="min-h-11"
                  @click="editingAmount = null"
                >
                  Renunță
                </UButton>
              </form>
              <div v-else class="flex flex-wrap items-center gap-x-3 gap-y-1 text-sm">
                <template v-if="family.customAmount !== null">
                  <span class="text-muted">
                    Sumă pusă de tine. Calculat: {{ formatLei(family.calculatedAmount) }}
                  </span>
                  <UButton variant="link" class="min-h-11 px-0" @click="editAmount(family)">
                    Schimbă
                  </UButton>
                  <UButton
                    variant="link"
                    color="neutral"
                    class="min-h-11 px-0"
                    :disabled="amountBusy"
                    @click="putAmount(family, null)"
                  >
                    Revino la calcul
                  </UButton>
                </template>
                <template v-else>
                  <UButton
                    v-if="family.lastCustom"
                    color="warning"
                    variant="soft"
                    class="min-h-11"
                    :loading="amountBusy"
                    @click="putAmount(family, family.lastCustom.amount)"
                  >
                    Pune {{ formatLei(family.lastCustom.amount) }}, ca în
                    {{ monthName(family.lastCustom.month) }}
                  </UButton>
                  <UButton
                    variant="link"
                    color="neutral"
                    class="min-h-11 px-0"
                    :aria-label="`Altă sumă pentru ${family.parentName}`"
                    @click="editAmount(family)"
                  >
                    Altă sumă
                  </UButton>
                </template>
              </div>
            </div>

            <!--
              The month's discounts, each with what it takes off. The lines above add up to the
              price before them and the total at the top is after them; without these lines the
              difference was nowhere, which is how a right bill gets "fixed" by hand (QA of
              26 September 2026, and the warning in E20/S5).
            -->
            <ul
              v-if="!family.alreadyInvoiced && family.discounts.length > 0"
              class="mt-3 pl-4 text-sm space-y-1 tabular-nums"
            >
              <li
                v-for="discount in family.discounts"
                :key="discount.id"
                class="flex flex-wrap justify-between gap-x-4"
                :class="family.customAmount === null ? '' : 'text-muted'"
              >
                <span>
                  Reducere „{{ discount.name }}”<template v-if="discount.type === 'percent'">
                    ({{ discount.value }}%)</template
                  >
                </span>
                <span v-if="family.customAmount === null">−{{ formatLei(discount.off) }}</span>
                <span v-else>nu se mai aplică</span>
              </li>
              <li
                v-if="family.customAmount === null && family.amount === 0 && family.listAmount > 0"
                class="text-muted"
              >
                Reducerile acoperă tot prețul lunii, deci luna iese fără plată.
              </li>
            </ul>
          </UCard>
        </template>
      </template>
    </template>

    <!-- Pinned, because the total is the thing that catches a wrong month: one bad group is
         invisible in a list, a total 300 lei off is not. -->
    <div
      v-if="worksheet && worksheet.families.length > 0 && !worksheet.issuedElsewhere"
      class="sticky -bottom-4 sm:-bottom-6 z-20 -mx-4 border-t border-default bg-default/95 backdrop-blur"
    >
      <div class="px-4 py-4 flex flex-col sm:flex-row sm:items-center gap-3">
        <div class="flex-1">
          <p class="text-2xl font-bold tabular-nums">{{ formatLei(grandTotal) }}</p>
          <p class="text-sm text-muted">
            <template v-if="worksheet.estimated">Estimat · </template>
            {{ countOf(billableCount, "factură", "facturi") }}
            <template v-if="waivedCount > 0"> · {{ waivedCount }} fără plată</template>
            <template v-if="skippedCount > 0"> · {{ skippedCount }} deja facturate</template>
            <template v-if="editingAmount !== null">
              · <span class="text-warning">salvează suma întâi</span>
            </template>
            <template v-if="worksheet.unmarked.length > 0">
              · <span class="text-warning">{{ worksheet.unmarked.length }} fără prezență</span>
            </template>
          </p>
        </div>
        <UButton
          v-if="!worksheet.estimated"
          size="lg"
          color="primary"
          class="justify-center"
          :disabled="!canIssue || sending"
          :loading="sending"
          @click="confirmOpen = true"
        >
          <template v-if="billableCount === 0">Consemnează luna</template>
          <template v-else>Emite {{ countOf(billableCount, "factură", "facturi") }}</template>
        </UButton>
      </div>
    </div>

    <AdminConfirmModal
      v-model:open="confirmOpen"
      :title="`Emiți facturile pe ${monthLabel}?`"
      :confirm-label="billableCount === 0 ? 'Consemnează luna' : 'Emite'"
      :loading="sending"
      @confirm="send"
    >
      <template #body>
        <p class="text-lg font-semibold tabular-nums">
          {{ countOf(billableCount, "factură", "facturi") }}, {{ formatLei(grandTotal) }}
        </p>
        <p v-if="worksheet && worksheet.unmarked.length > 0" class="mt-2 text-warning">
          {{ countOf(worksheet.unmarked.length, "oră fără prezență", "ore fără prezență") }} nu
          intră pe facturi.
        </p>
        <p v-if="missingSums.length > 0" class="mt-2 text-warning">
          Fără suma înțeleasă: {{ missingSums.map((row) => row.parentName).join(", ") }}.
        </p>
      </template>
    </AdminConfirmModal>
  </AdminPage>
</template>

<script setup lang="ts">
import { countOf, nounFor } from "~/composables/useRomanianCount";
import { computed, onMounted, reactive, ref } from "vue";
import { useInvoiceApi } from "~/composables/api/useInvoiceApi";
import { useNotifications } from "~/composables/useNotifications";
import { apiErrorMessage } from "~/composables/useApiError";
import { formatDateKey, formatLei } from "~/composables/useAdminFormat";
import { todayKey } from "~/composables/useAttendanceCalendar";
import { classMoment, registerLink } from "~/composables/useToday";
import { getWeekdayName } from "~/composables/useUtils";
import { FIRST_PLATFORM_MONTH } from "~/composables/useAutoInvoicing";
import { orderByGroup, primaryGroupOf } from "~/composables/useInvoiceWorksheetOrder";
import type { InvoiceWorksheet, InvoiceWorksheetRow } from "~/types/invoice.types";

/**
 * Where a month's invoices are issued — E15/S9.
 *
 * The school has always charged per session held. S0 put that arithmetic on a screen: somebody
 * typed the count per child and the server multiplied. S9 took the typing away too. The count is
 * read from the month's registers — a session with no register never happened and bills nobody, a
 * held one bills the whole group, a vacation one bills only who came — and this screen shows it,
 * lets it be unfolded, and puts the sessions with no register above everything else.
 *
 * "No manual invoicing" does not mean "no eyes". It means the eyes look at what happened, not at
 * what somebody typed — and when what happened is not what should be billed, the person says so
 * here, per child, as a recorded correction: what the registers say stays visible next to it, and
 * the server keeps who decided, when and why. The invoice carries a single product line, so the
 * correction changes the amount without the document ever contradicting the registers.
 */
definePageMeta({
  layout: "dashboard" as any,
  middleware: "admin-check" as any,
  title: "Emitere facturi",
});

/** 87,50 lei for the first child, 62,50 for each sibling. Mirrors `pricing.ts`, for the per-line hint only. */
const FIRST_CHILD_PER_SESSION = 87.5;
const SIBLING_PER_SESSION = 62.5;

const MONTHS = [
  "ianuarie",
  "februarie",
  "martie",
  "aprilie",
  "mai",
  "iunie",
  "iulie",
  "august",
  "septembrie",
  "octombrie",
  "noiembrie",
  "decembrie",
];

const {
  fetchWorksheet,
  issueInvoices,
  setFamilyMonthAmount,
  setSessionCountOverride,
  clearSessionCountOverride,
} = useInvoiceApi();
const { success, error: notifyError } = useNotifications();

type WorksheetChild = InvoiceWorksheetRow["children"][number];

/**
 * The other groups a child's classes came from this month. A child transferred mid-month is listed
 * under the new group, and its lines hold the old group's classes before the move — which the row
 * used to show with the new group's name only (QA of 26 September 2026).
 */
const earlierGroupsOf = (child: WorksheetChild): string[] => [
  ...new Set(child.lines.map((line) => line.groupName).filter((name) => name !== child.groupName)),
];

const worksheet = ref<InvoiceWorksheet | null>(null);
const loading = ref(true);
const loadError = ref<string | null>(null);
const sending = ref(false);
/** A month is issued once and its invoices are not taken back, so the press is asked about. */
const confirmOpen = ref(false);
/**
 * The month before this one, from the local calendar — the month in progress is never issuable
 * (E15 S9), and `toISOString()` gave the UTC month, the previous one on the 1st before 03:00.
 */
const previousMonth = (now: Date = new Date()): string => {
  const first = new Date(now.getFullYear(), now.getMonth() - 1, 1);
  return `${first.getFullYear()}-${String(first.getMonth() + 1).padStart(2, "0")}`;
};
/** Everything before it was issued by hand in SmartBill; the server refuses it too. */
/** `?luna=2027-01`, from „Azi" and from the automation's card. */
const asked = useRoute().query.luna;
const monthIssued = ref(
  typeof asked === "string" && /^\d{4}-(0[1-9]|1[0-2])$/.test(asked)
    ? asked
    : [previousMonth(), FIRST_PLATFORM_MONTH].sort()[1]!
);

/** By group, not alphabetically — see `useInvoiceWorksheetOrder` for why. */
const families = computed(() => orderByGroup(worksheet.value?.families ?? []));

const monthLabel = computed(() => {
  const [year, month] = monthIssued.value.split("-");
  return `${MONTHS[Number(month) - 1] ?? month} ${year}`;
});

/**
 * Why a month still being taught cannot be issued, and how much of it is still to be held: those
 * classes have no register because they have not happened, which the server counts apart from the
 * ones that should have one (`notYetHeld`).
 */
const notTaughtYet = computed(() => {
  const sheet = worksheet.value;
  if (!sheet) return "";
  if (sheet.estimated) {
    return `Atât ar ieși dacă se țin toate orele din orar. Orele de vacanță nu intră până nu vine copilul. Facturile se fac din prezențe, după ${formatDateKey(sheet.to)}.`;
  }
  const ahead = sheet.notYetHeld;
  const toHold =
    ahead === 0
      ? ""
      : ahead === 1
        ? "; până atunci mai e o ședință de ținut"
        : `; până atunci mai sunt ${countOf(ahead, "ședință", "ședințe")} de ținut`;
  return `Ultima ei săptămână de cursuri se încheie pe ${formatDateKey(sheet.to)}${toHold}. Facturile se emit după aceea, din prezențe.`;
});

/** The heading, shown only on the first family of each group's run. */
const groupHeadingFor = (family: InvoiceWorksheetRow): string | null => {
  const index = families.value.indexOf(family);
  const own = primaryGroupOf(family);
  const previous = index > 0 ? primaryGroupOf(families.value[index - 1]!) : null;

  const key = (group: ReturnType<typeof primaryGroupOf>) => (group ? `${group.groupId}` : "none");
  if (index > 0 && key(own) === key(previous)) return null;

  if (!own) return "Fără grupă";
  return own.weekday
    ? `${own.groupName} · ${weekdayLabel(own.weekday)}`
    : (own.groupName ?? "Fără grupă");
};

const weekdayLabel = (weekday: number) => getWeekdayName(weekday);

/** Which children are unfolded to their sessions. */
const open = ref(new Set<number>());
const isOpen = (childId: number) => open.value.has(childId);
const toggle = (childId: number) => {
  const next = new Set(open.value);
  if (next.has(childId)) next.delete(childId);
  else next.add(childId);
  open.value = next;
};

/**
 * The per-line hint mirrors the server's rule: the full rate goes to the child with the most
 * sessions, the sibling rate to the rest. The family total shown is the server's own `amount`,
 * which also carries the month's discounts — this hint is per line and does not.
 */
const rateFor = (family: InvoiceWorksheetRow, childId: number) => {
  const ranked = [...family.children]
    .filter((child) => child.sessions > 0)
    .sort((a, b) => b.sessions - a.sessions);
  const index = ranked.findIndex((child) => child.childId === childId);
  if (index === -1) return FIRST_CHILD_PER_SESSION;
  return index === 0 ? FIRST_CHILD_PER_SESSION : SIBLING_PER_SESSION;
};

/** The group is the heading above the card; said again only when this child is in another one. */
const groupNoteFor = (family: InvoiceWorksheetRow, child: WorksheetChild): string => {
  const own = child.groupId === primaryGroupOf(family)?.groupId ? null : child.groupName;
  const earlier = earlierGroupsOf(child);
  return [own, earlier.length > 0 ? `înainte în ${earlier.join(", ")}` : null]
    .filter(Boolean)
    .join(" · ");
};

const lineTotal = (family: InvoiceWorksheetRow, childId: number) => {
  const child = family.children.find((row) => row.childId === childId);
  if (!child) return 0;
  return Math.round(child.sessions * rateFor(family, childId) * 100) / 100;
};

/**
 * What is being typed, per child, until it is committed. Keyed by child because the sheet reloads
 * after every save and the rows are rebuilt; an entry exists only while the field has been touched.
 */
const drafts = reactive<Record<number, string | number>>({});
const reasons = reactive<Record<number, string>>({});
const saving = ref(new Set<number>());

const draftFor = (child: WorksheetChild) => drafts[child.childId] ?? child.sessions;
const reasonFor = (child: WorksheetChild) => reasons[child.childId] ?? child.override?.reason ?? "";

const withSaving = async (childId: number, work: () => Promise<void>) => {
  saving.value = new Set(saving.value).add(childId);
  try {
    await work();
    // Reloaded, not patched: the family total and the sibling rate are the server's business.
    await load({ keepOpen: true });
  } catch (err) {
    notifyError("Nu am putut salva corectura", apiErrorMessage(err));
  } finally {
    const next = new Set(saving.value);
    next.delete(childId);
    saving.value = next;
  }
};

/**
 * Commits the typed number. Equal to the count means "no correction" — an existing one is cleared
 * rather than stored as a correction that changes nothing. Equal to what is already billed means
 * nothing to do.
 */
const commit = async (family: InvoiceWorksheetRow, child: WorksheetChild) => {
  const raw = drafts[child.childId];
  if (raw === undefined || family.alreadyInvoiced) return;
  delete drafts[child.childId];

  const value = raw === "" ? NaN : Number(raw);
  if (!Number.isInteger(value) || value < 0) {
    notifyError("Numărul de ședințe trebuie să fie un întreg, zero sau mai mare.");
    return;
  }
  if (value === child.sessions) return;

  await withSaving(child.childId, async () => {
    if (value === child.counted) {
      await clearSessionCountOverride(monthIssued.value, child.childId);
    } else {
      const reason = reasonFor(child).trim();
      await setSessionCountOverride({
        monthIssued: monthIssued.value,
        childId: child.childId,
        sessions: value,
        reason: reason || undefined,
      });
    }
  });
};

/** The reason on its own: the number stays, the words change. Only ever on a correction on file. */
const commitReason = async (child: WorksheetChild) => {
  const typed = reasons[child.childId];
  if (typed === undefined || !child.override) return;
  delete reasons[child.childId];

  const reason = typed.trim();
  if (reason === (child.override.reason ?? "")) return;

  await withSaving(child.childId, async () => {
    await setSessionCountOverride({
      monthIssued: monthIssued.value,
      childId: child.childId,
      sessions: child.override!.sessions,
      reason: reason || undefined,
    });
  });
};

const editingAmount = ref<number | null>(null);
const amountDraft = ref("");
const amountBusy = ref(false);

const editAmount = (family: InvoiceWorksheetRow) => {
  amountDraft.value = String(family.amount);
  editingAmount.value = family.parentId;
};

const monthName = (month: string) => MONTHS[Number(month.split("-")[1]) - 1] ?? month;

/** Families with a sum of their own in an earlier month and none in this one. */
const missingSums = computed(() =>
  billable.value.filter((family) => family.lastCustom && family.customAmount === null)
);

const putLastSums = async () => {
  if (amountBusy.value) return;
  amountBusy.value = true;
  try {
    for (const family of missingSums.value) {
      await setFamilyMonthAmount(monthIssued.value, family.parentId, family.lastCustom!.amount);
    }
  } catch (err) {
    notifyError("Nu am putut pune toate sumele", apiErrorMessage(err));
  } finally {
    await load({ keepOpen: true });
    amountBusy.value = false;
  }
};

const putAmount = async (family: InvoiceWorksheetRow, amount: number | null) => {
  if (amountBusy.value) return;
  amountBusy.value = true;
  try {
    await setFamilyMonthAmount(monthIssued.value, family.parentId, amount);
    editingAmount.value = null;
    await load({ keepOpen: true });
  } catch (err) {
    notifyError("Nu am putut salva suma", apiErrorMessage(err));
  } finally {
    amountBusy.value = false;
  }
};

const saveAmount = async (family: InvoiceWorksheetRow) => {
  const amount = amountDraft.value === "" ? NaN : Number(amountDraft.value);
  if (!Number.isFinite(amount) || amount < 0) {
    notifyError("Scrie suma în lei. Zero înseamnă nimic de plată luna asta.");
    return;
  }
  await putAmount(family, amount);
};

const billable = computed(() => families.value.filter((family) => !family.alreadyInvoiced));

const grandTotal = computed(
  () => Math.round(billable.value.reduce((sum, family) => sum + family.amount, 0) * 100) / 100
);

/** Families who will receive an actual invoice, with a sum on it. */
const billableCount = computed(() => billable.value.filter((family) => family.amount > 0).length);

/**
 * Families whose month comes to nothing. They still get a row, marked as waived, and no document.
 * Counted separately on the button: "12 facturi" alongside "3 fără plată" says the month is fully
 * handled, where a bare "12" would leave three families looking forgotten.
 */
const waivedCount = computed(() => billable.value.filter((family) => family.amount === 0).length);

const skippedCount = computed(
  () => families.value.filter((family) => family.alreadyInvoiced && !family.draft).length
);

/** Families whose month is only a draft from before SmartBill issued for real. */
const draftCount = computed(() => families.value.filter((family) => family.draft).length);

/**
 * `keepOpen` for the reload after a correction: the person is looking at one child's sessions and
 * should not find them folded away because a number was saved.
 */
const load = async ({ keepOpen = false } = {}) => {
  loadError.value = null;
  if (!keepOpen) {
    loading.value = true;
    open.value = new Set();
    // A sum typed for one month must not be saved on the next one opened.
    editingAmount.value = null;
  }
  // A cleared month field sent `monthIssued=` and printed the validator's English in the error card
  // (QA of 26 September 2026). There is nothing to ask the server about a month nobody picked.
  if (!/^\d{4}-(0[1-9]|1[0-2])$/.test(monthIssued.value)) {
    worksheet.value = null;
    loadError.value = "Alege luna de facturat.";
    loading.value = false;
    return;
  }
  try {
    worksheet.value = await fetchWorksheet(monthIssued.value);
  } catch (err) {
    loadError.value = apiErrorMessage(err, "Nu am putut încărca fișa lunii.");
  } finally {
    loading.value = false;
  }
};

/**
 * Only the month on screen, once taught, with something to record. A cleared or retyped month
 * left the previous month's worksheet — and its live button — behind.
 */
const canIssue = computed(
  () =>
    !!worksheet.value &&
    worksheet.value.month === monthIssued.value &&
    worksheet.value.issuable &&
    // A sum still being typed is not saved, and the month would leave without it.
    editingAmount.value === null &&
    !amountBusy.value &&
    billableCount.value + waivedCount.value > 0
);

const send = async () => {
  if (!canIssue.value) return;
  sending.value = true;
  try {
    // The day the office presses: it is when the family learns what it owes, and the seven days
    // run from it (E16 S7). The first of the next month, printed before, made a month issued late
    // overdue on arrival and one issued early dated in the future (QA of 26 September 2026).
    const result = await issueInvoices({ monthIssued: monthIssued.value, dateIssued: todayKey() });

    const issued = result?.issued?.length ?? 0;
    const waived = result?.waived?.length ?? 0;
    // E16/S2: the fiscal documents are made afterwards, off this request. Said here, so "emise"
    // is not read as "already in SmartBill" — the month's page shows each one's state.
    const queued =
      result?.issued?.filter((invoice) => invoice.fiscalStatus === "pending").length ?? 0;
    const skipped = result?.skipped?.length ?? 0;
    // What this press issued, summed from what came back — not the sheet's total. Two admins
    // pressing together left the second one reading "0 facturi emise · 600 lei" (QA of 26
    // September 2026): the sum of invoices somebody else had just issued.
    if (issued === 0 && waived === 0 && skipped > 0) {
      success(
        "Luna era deja emisă",
        "Altcineva a emis-o înaintea ta — fișa de mai jos arată ce s-a emis."
      );
    } else {
      const total = (result?.issued ?? []).reduce((sum, invoice) => sum + invoice.amount, 0);
      const details = [formatLei(total)];
      if (waived > 0)
        details.push(countOf(waived, "lună consemnată", "luni consemnate") + " fără plată");
      if (queued > 0) details.push(`${queued} în coadă pentru SmartBill`);
      success(countOf(issued, "factură emisă", "facturi emise"), details.join(" · "));
    }
    // Reloaded rather than adjusted by hand: everything just issued comes back marked, which is
    // also what makes a second pass safe after a family enrols mid-month.
    confirmOpen.value = false;
    await load();
  } catch (err) {
    notifyError("Nu am putut emite facturile", apiErrorMessage(err));
  } finally {
    sending.value = false;
  }
};

onMounted(() => load());
</script>
