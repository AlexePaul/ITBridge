<template>
  <AdminPage :title="title" back-to="/admin/profiles">
    <!-- An erased family is a closed row and is not edited. -->
    <template v-if="profile && !profile.erasedAt" #actions>
      <UButton
        :to="`/admin/profiles/${profile.id}/edit`"
        icon="i-lucide-pencil"
        color="neutral"
        variant="outline"
        class="min-h-11"
      >
        Editează
      </UButton>
    </template>

    <AdminLoading v-if="loading" />

    <AdminError v-else-if="loadError" :message="loadError" @retry="load" />

    <AdminEmpty
      v-else-if="!profile"
      title="Familia asta nu există."
      description="Poate a fost ștearsă, sau adresa e greșită."
      icon="i-lucide-user-x"
    />

    <div v-else class="space-y-4">
      <UAlert
        v-if="retention"
        color="warning"
        variant="subtle"
        icon="i-lucide-door-open"
        :title="`Familia a plecat pe ${formatDateKey(retention.withdrawnAt)}`"
      />

      <UCard>
        <h2 class="sr-only">Părinți</h2>
        <div class="space-y-4">
          <AdminContactRow
            v-for="contact in familyContacts(profile)"
            :key="`${contact.label}-${contact.name}`"
            :contact="contact"
          />
          <p v-if="profile.address" class="text-sm text-muted">{{ profile.address }}</p>
        </div>
      </UCard>

      <!-- What the family still owes, and the way to record it, without a trip to another screen. -->
      <UCard v-if="owed.length > 0">
        <h2 class="mb-3 font-semibold">De încasat</h2>
        <ul class="space-y-2">
          <li
            v-for="row in owed"
            :key="row.invoiceId"
            class="flex flex-wrap items-center justify-between gap-3"
          >
            <p>
              <span class="font-medium tabular-nums">{{ formatLei(row.outstanding) }}</span>
              pe {{ formatMonth(row.monthIssued) }},
              <span class="text-sm" :class="row.daysOverdue > 0 ? 'text-error' : 'text-muted'">
                {{
                  row.daysOverdue > 0
                    ? `întârziat de ${countOf(row.daysOverdue, "zi", "zile")}`
                    : `până pe ${formatDateKey(row.dueOn)}`
                }}
              </span>
            </p>
            <UButton
              variant="soft"
              class="min-h-11"
              :aria-label="`Încasează ${formatMonth(row.monthIssued)}`"
              @click="collect(row)"
            >
              Încasează
            </UButton>
          </li>
        </ul>
      </UCard>

      <UCard>
        <div class="mb-3 flex items-center justify-between gap-3">
          <h2 class="font-semibold">Copii</h2>
          <UButton
            v-if="!profile.erasedAt"
            variant="soft"
            icon="i-lucide-plus"
            class="min-h-11"
            :to="`/admin/profiles/${profile.id}/children/new`"
          >
            Copil nou
          </UButton>
        </div>
        <ul v-if="profile.children?.length" class="divide-y divide-default">
          <li v-for="child in profile.children" :key="child.id">
            <NuxtLink
              :to="`/admin/children/${child.id}/edit`"
              class="flex min-h-14 items-center gap-3 py-2 hover:text-primary"
            >
              <span class="min-w-0 flex-1">
                <span class="block font-medium">
                  {{ child.firstName }} {{ child.lastName }}
                  <span class="text-sm font-normal text-muted">{{
                    formatAge(child.birthDate)
                  }}</span>
                </span>
                <span
                  class="block text-sm"
                  :class="child.group ? 'text-muted' : 'text-warning font-medium'"
                >
                  {{ child.group ? groupMoment(child.group) : "Fără grupă" }}
                </span>
              </span>
              <UIcon name="i-lucide-chevron-right" class="size-5 shrink-0 text-muted" />
            </NuxtLink>
          </li>
        </ul>
        <p v-else class="text-muted">Familia nu are încă niciun copil.</p>
      </UCard>

      <AdminAdvanced hint="Recomandare, plecare, acorduri, clientul din SmartBill, datele familiei">
        <div class="-my-6 divide-y divide-default">
          <section v-if="profile.account" class="space-y-3 py-6">
            <h2 class="font-semibold">Cont</h2>
            <!-- Review of 26 September 2026: an account created from the claim link is not attached to
             the family until the office approves it, here or in Aprobări — approving is what hands
             the family's data over. A refused one no longer stands in the way of a new link: it may
             have been a stranger's, and the real family may still be without a way in. -->
            <div v-if="profile.account?.viaClaim" class="flex flex-wrap items-center gap-3">
              <UBadge :color="account.color" variant="subtle">{{ account.label }}</UBadge>
              <p class="text-sm text-muted flex-1 min-w-0">
                Cont creat din linkul de cont, încă nelegat de familie. Aprobarea îl leagă și îi
                arată datele familiei — dacă nu ești sigur că e al familiei, sun-o întâi. Îl poți
                respinge din
                <NuxtLink to="/admin/approvals" class="text-primary underline">Aprobări</NuxtLink>.
              </p>
              <UButton
                v-if="account.canApprove"
                icon="i-lucide-check"
                class="min-h-11"
                :loading="approvalBusy"
                @click="approveAccount"
              >
                Aprobă
              </UButton>
            </div>

            <!-- Review of 26 September 2026: the account's gates, and a way to approve a refused family
             again — the refusal mail tells it „ne uităm încă o dată", and this is where somebody
             who looks again can act on it. -->
            <div v-else class="flex flex-wrap items-center gap-3">
              <UBadge :color="account.color" variant="subtle">{{ account.label }}</UBadge>
              <!-- Terms §14: while suspended, the day and the reason the family was mailed — and the one
               thing to do, lift it. -->
              <p v-if="profile.account.suspendedAt" class="text-sm text-muted flex-1 min-w-0">
                Suspendat pe {{ formatDate(profile.account.suspendedAt) }}.
                <template v-if="profile.account.suspensionReason">
                  Motivul trimis familiei: „{{ profile.account.suspensionReason }}"
                </template>
              </p>
              <p v-else class="text-sm text-muted flex-1 min-w-0">
                <template v-if="profile.account.approvalDecidedAt">
                  Decizie luată pe {{ formatDate(profile.account.approvalDecidedAt) }}.
                </template>
                <template v-if="!profile.account.emailConfirmed">
                  Adresa de email nu e confirmată încă.
                </template>
              </p>
              <UButton
                v-if="account.canApprove"
                icon="i-lucide-check"
                class="min-h-11"
                :loading="approvalBusy"
                @click="approveAccount"
              >
                Aprobă
              </UButton>
              <UButton
                v-if="account.canReactivate"
                icon="i-lucide-lock-open"
                class="min-h-11"
                :loading="suspensionBusy"
                @click="reactivateAccount"
              >
                Ridică suspendarea
              </UButton>
              <UButton
                v-if="account.canSuspend"
                icon="i-lucide-lock"
                color="error"
                variant="outline"
                class="min-h-11"
                @click="openSuspend"
              >
                Suspendă contul
              </UButton>
            </div>
          </section>
          <!--
        E07/S2 — the office side of the parent's switch: a consent signed on paper, or a withdrawal
        asked for on the phone. Each button names its child, so a family of three is three distinct
        controls to a screen reader rather than three identical ones.
      -->
          <section v-if="profile.children && profile.children.length > 0" class="space-y-3 py-6">
            <h2 class="font-semibold">Acorduri pentru lucrări</h2>

            <p v-if="consentsError" class="text-sm text-error">{{ consentsError }}</p>
            <div v-else-if="consents" class="space-y-3">
              <div
                v-for="child in consents.children"
                :key="child.childId"
                class="flex flex-col sm:flex-row sm:items-center justify-between gap-3 border border-default rounded-lg p-3"
              >
                <div>
                  <p class="font-medium">{{ child.firstName }} {{ child.lastName }}</p>
                  <p class="text-sm text-muted">
                    {{ consentSummary(consentFor(child, "promotion")) }}
                  </p>
                </div>
                <UButton
                  v-if="consentFor(child, 'promotion').inForce"
                  color="error"
                  variant="subtle"
                  class="min-h-11 justify-center"
                  :aria-label="`Retrage acordul pentru ${child.firstName} ${child.lastName}`"
                  @click="askConsent(child, 'revoke')"
                >
                  Retrage acordul
                </UButton>
                <UButton
                  v-else
                  variant="subtle"
                  class="min-h-11 justify-center"
                  :aria-label="`Consemnează acordul pentru ${child.firstName} ${child.lastName}`"
                  @click="askConsent(child, 'grant')"
                >
                  Consemnează acordul
                </UButton>
              </div>
              <p class="text-xs text-muted">
                {{ PURPOSE_LABELS.promotion }}: site, paginile școlii din rețelele sociale,
                prezentări.
                <NuxtLink to="/acord-lucrari" class="underline">Textul acordului</NuxtLink>
              </p>
            </div>
          </section>

          <!--
        The referral reward — E20/S5, a bump in each direction.

        Here rather than on /admin/reduceri because here the family is already named: from the
        discounts screen the same control needs a picker first, which is the field the form already
        asks for. Each press up is one more month at half price, never a deeper cut on one month.
      -->
          <section class="space-y-3 py-6">
            <h2 class="font-semibold">Recomandare</h2>

            <div class="flex flex-wrap items-center justify-between gap-4">
              <div class="max-w-xl space-y-1">
                <p class="text-muted">
                  Scade <strong>50%</strong> din factură, o lună de fiecare apăsare. Apare în lista
                  de reduceri și se scade automat la emitere.
                </p>
                <p v-if="referralMonths.length" class="font-medium">
                  {{ referralSummary }}
                </p>
                <p v-else class="text-muted">Nicio lună acordată.</p>
              </div>

              <div class="flex items-center gap-2">
                <UButton
                  color="neutral"
                  variant="subtle"
                  class="min-h-11"
                  icon="i-lucide-minus"
                  aria-label="Scoate ultima lună"
                  :loading="referralBusy === 'down'"
                  :disabled="Boolean(referralBusy) || referralMonths.length === 0"
                  @click="(event: MouseEvent) => bumpReferral(-1, event)"
                />
                <span class="min-w-14 text-center text-lg font-semibold tabular-nums">
                  {{ countOf(referralMonths.length, "lună", "luni") }}
                </span>
                <UButton
                  color="primary"
                  variant="solid"
                  class="min-h-11"
                  icon="i-lucide-plus"
                  aria-label="Mai adaugă o lună"
                  :loading="referralBusy === 'up'"
                  :disabled="Boolean(referralBusy)"
                  @click="(event: MouseEvent) => bumpReferral(1, event)"
                />
              </div>
            </div>
          </section>

          <!--
        E04/S5 and E22/S3 — the family's departure, and the day its data goes.

        A day somebody records, never one the platform infers: a family taking a term off is the one
        a guess would erase. The due day and the hold are the server's answer, like everything this
        page shows about money and terms.
      -->
          <section v-if="retentionTerms" class="space-y-3 py-6">
            <h2 class="font-semibold">Retragere</h2>

            <div v-if="retention" class="space-y-3">
              <p>
                Retrasă din <strong>{{ formatDateKey(retention.withdrawnAt) }}</strong
                >. Datele familiei se șterg singure pe
                <strong>{{ formatDateKey(retention.dueOn) }}</strong
                >; facturile rămân.
              </p>
              <UAlert
                v-if="retention.hold"
                color="warning"
                variant="subtle"
                icon="i-lucide-triangle-alert"
                :title="RETENTION_HOLD_LABELS[retention.hold]"
              />
              <UButton
                color="neutral"
                variant="subtle"
                class="min-h-11"
                :loading="withdrawalBusy"
                @click="reinstate"
              >
                Anulează retragerea
              </UButton>
            </div>

            <div v-else class="space-y-4">
              <p class="text-muted max-w-2xl">
                Consemnează ziua în care familia a plecat. După
                {{ retentionTerms.familyMonths }} luni de la ea, datele familiei se șterg singure —
                facturile rămân. Până atunci, retragerea se poate anula.
              </p>
              <div class="flex flex-wrap items-end gap-4">
                <UFormField name="withdrawnOn" label="Ziua retragerii">
                  <AdminDateField v-model="withdrawnOn" :max="today" label="ziua retragerii" />
                </UFormField>
                <UButton
                  color="warning"
                  class="min-h-11"
                  :loading="withdrawalBusy"
                  :disabled="!withdrawnOn"
                  @click="withdraw"
                >
                  Consemnează retragerea
                </UButton>
              </div>
            </div>
          </section>

          <!--
        E07/S4 from the office's side. Terms §17 and the privacy notice §8 send families to the school
        by phone or email, and a family with no account can reach its data no other way: the export
        is the document the portal gives, and the request joins the same queue, where the erasure
        itself happens.
      -->
          <section v-if="profile && !profile.erasedAt" class="space-y-3 py-6">
            <h2 class="font-semibold">Datele familiei</h2>

            <div class="space-y-5">
              <div class="flex flex-wrap items-center gap-3">
                <UButton
                  color="neutral"
                  variant="subtle"
                  class="min-h-11"
                  icon="i-lucide-download"
                  :loading="exportBusy"
                  @click="downloadExport"
                >
                  Exportă datele familiei
                </UButton>
                <p class="text-sm text-muted">
                  Tot ce ține școala despre familie, pentru cine cere.
                </p>
              </div>

              <div v-if="profile.erasureRequestedAt" class="space-y-3">
                <p>
                  Familia a cerut ștergerea datelor pe
                  <strong>{{
                    formatDateKey(todayKey(new Date(profile.erasureRequestedAt)))
                  }}</strong
                  >. Ștergerea se face din
                  <NuxtLink to="/admin/stergeri" class="underline">Ștergeri</NuxtLink>.
                </p>
                <UButton
                  color="neutral"
                  variant="subtle"
                  class="min-h-11"
                  :loading="erasureBusy"
                  @click="withdrawErasureRequest"
                >
                  Retrage cererea familiei
                </UButton>
              </div>

              <div v-else class="space-y-3">
                <p class="text-muted max-w-2xl">
                  Dacă familia a cerut ștergerea datelor la telefon, pe email sau la birou,
                  consemnează cererea aici. Apare apoi în lista de ștergeri, iar cele 30 de zile
                  curg de azi.
                </p>
                <div class="flex flex-wrap items-end gap-4">
                  <UFormField name="erasureVia" label="Cum a cerut">
                    <USelect v-model="erasureVia" :items="erasureChannelItems" class="min-w-44" />
                  </UFormField>
                  <UButton
                    color="warning"
                    class="min-h-11"
                    :loading="erasureBusy"
                    @click="recordErasure"
                  >
                    Consemnează cererea de ștergere
                  </UButton>
                </div>
              </div>
            </div>
          </section>
          <section v-if="!profile.erasedAt" class="space-y-3 py-6">
            <h2 class="font-semibold">Client în SmartBill</h2>
            <p v-if="profile.smartBillClient">
              {{ profile.smartBillClient.name }}
              <span class="block text-sm text-muted">
                {{ profile.smartBillClient.address }}, {{ profile.smartBillClient.city }},
                {{ profile.smartBillClient.county }}
              </span>
            </p>
            <p v-else class="text-muted">Niciunul încă. Facturile familiei așteaptă până îl pui.</p>
            <UButton variant="subtle" class="min-h-11" @click="openClient">
              {{ profile.smartBillClient ? "Schimbă" : "Pune clientul" }}
            </UButton>
            <AdminSmartBillClientModal
              v-model:open="clientOpen"
              :parent-id="profile.id"
              :initial="clientStart"
              @saved="(client) => (profile = { ...profile!, smartBillClient: client })"
            />
          </section>
          <AdminTestInvoice v-if="!profile.erasedAt" :parent-id="profile.id" />
          <section class="py-6">
            <UButton
              variant="outline"
              color="error"
              class="min-h-11"
              :to="`/admin/profiles/${profile.id}/confirmation`"
            >
              Șterge familia
            </UButton>
          </section>
        </div>
      </AdminAdvanced>

      <AdminConfirmModal
        v-model:open="consentConfirmOpen"
        :title="consentAction === 'grant' ? 'Consemnează acordul' : 'Retrage acordul'"
        :confirm-label="consentAction === 'grant' ? 'Consemnează' : 'Retrage'"
        :danger="consentAction === 'revoke'"
        :loading="consentBusy"
        @confirm="confirmConsent"
      >
        <template #body>
          <p v-if="consentAction === 'grant'">
            Consemnezi că familia a acceptat ca lucrările făcute de
            <strong>{{ consentChild?.firstName }}</strong> să apară în materialele școlii. Fă asta
            doar cu formularul semnat în mână: familia primește un email care spune că acordul a
            fost consemnat de birou.
          </p>
          <p v-else>
            Retragi acordul pentru lucrările făcute de
            <strong>{{ consentChild?.firstName }}</strong
            >. Familia primește confirmarea, iar biroul un mesaj cu ce trebuie scos de pe site și
            din rețelele sociale.
          </p>
        </template>
      </AdminConfirmModal>
    </div>

    <AdminPaymentModal v-model:open="paymentOpen" :row="paymentRow" @recorded="loadOwed" />

    <!-- Terms §14. The reason is not a note between admins, as a refusal's is: it goes in the email
         the family receives, so the form says so, and refuses to send without one. -->
    <UModal v-model:open="suspendOpen" title="Suspendă contul">
      <template #body>
        <div class="space-y-4">
          <p>
            Familia nu se mai poate autentifica în portal, iar sesiunile deschise se închid.
            Înscrierea copiilor, facturile și mesajele despre ore continuă ca până acum (termenii
            §14).
          </p>
          <UFormField
            label="Motiv"
            hint="Pleacă în emailul către familie, exact cum îl scrii."
            required
            :error="suspendError ?? undefined"
          >
            <UTextarea
              v-model="suspendReason"
              :rows="3"
              :maxlength="500"
              placeholder="Contul a fost folosit de persoane din afara familiei."
              class="w-full"
            />
          </UFormField>
        </div>
      </template>
      <template #footer>
        <div class="flex justify-end gap-2 w-full">
          <UButton color="neutral" variant="ghost" @click="suspendOpen = false">Renunță</UButton>
          <UButton color="error" :loading="suspensionBusy" @click="suspendAccount"
            >Suspendă</UButton
          >
        </div>
      </template>
    </UModal>
  </AdminPage>
</template>
<script setup lang="ts">
import { useSmartBillClientsApi } from "~/composables/api/useSmartBillClientsApi";
import { countOf } from "~/composables/useRomanianCount";
import { useDiscountsApi } from "~/composables/api/useDiscountsApi";
import {
  ERASURE_REQUEST_CHANNEL_LABELS,
  usePrivacyApi,
  type ErasureRequestChannel,
} from "~/composables/api/usePrivacyApi";
import { useProfileApi } from "~/composables/api/useProfileApi";
import { useUserApi } from "~/composables/api/useUserApi";
import { accountState } from "~/composables/useAccountState";
import { apiErrorMessage } from "~/composables/useApiError";
import { useNotifications } from "~/composables/useNotifications";
import { formatAge, formatDateKey, formatLei, formatMonth } from "~/composables/useAdminFormat";
import { useInvoiceApi } from "~/composables/api/useInvoiceApi";
import { familyContacts } from "~/composables/useFamilyForm";
import type { Group } from "~/types/group.types";
import type { ArrearsRow } from "~/types/arrears.types";
import { todayKey } from "~/composables/useAttendanceCalendar";
import { RETENTION_HOLD_LABELS } from "~/types/retention.types";
import type { RetentionRow, RetentionTerms } from "~/types/retention.types";
import type { Profile, SmartBillClient } from "~/types/profile.types";
import { formatTime, getWeekdayName } from "~/composables/useUtils";
import { consentFor, consentSummary } from "~/composables/useConsent";
import { PURPOSE_LABELS } from "~/types/consent.types";
import type { ChildConsents, FamilyConsents } from "~/types/consent.types";

const route = useRoute();
const profileApi = useProfileApi();
const discountsApi = useDiscountsApi();
const privacyApi = usePrivacyApi();
const { success, error } = useNotifications();
const profile: Ref<Profile | null> = ref(null);
const loading = ref(true);
const loadError = ref<string | null>(null);

const title = computed(() => (profile.value ? `Familia ${profile.value.lastName}` : "Familie"));

const groupMoment = (group: Group) =>
  `${group.name} · ${getWeekdayName(group.weekday)} ${formatTime(group.startTime)}`;

/** The family's rows of the arrears list — the one definition of what is still owed (E16/S7). */
const invoiceApi = useInvoiceApi();
const owed = ref<ArrearsRow[]>([]);
const paymentOpen = ref(false);
const { fetchMissing } = useSmartBillClientsApi();
const clientOpen = ref(false);
const clientStart = ref<SmartBillClient>({ name: "", address: "", city: "", county: "" });
/** The current client, or what the server reads off the family's address. */
const openClient = async () => {
  const family = profile.value;
  if (!family) return;
  const missing = family.smartBillClient ? [] : await fetchMissing().catch(() => []);
  clientStart.value = family.smartBillClient ??
    missing.find((row) => row.parentId === family.id)?.suggested ?? {
      name: `${family.lastName} ${family.firstName}`,
      address: family.address ?? "",
      city: "",
      county: "",
    };
  clientOpen.value = true;
};
const paymentRow = ref<ArrearsRow | null>(null);

const loadOwed = async () => {
  try {
    const rows = await invoiceApi.fetchArrears();
    owed.value = rows.filter((row) => row.parentId === profile.value?.id);
  } catch {
    // The page is about the family; what it owes is also on „De încasat".
    owed.value = [];
  }
};

const collect = (row: ArrearsRow) => {
  paymentRow.value = row;
  paymentOpen.value = true;
};

/**
 * The referral reward — E20/S5, a bump in each direction.
 *
 * The month list is always the server's answer, never this page adding one to what it had: the two
 * would disagree the moment somebody removed a month from `/admin/reduceri` in another tab, and the
 * disagreement would show up as a `−` press taking back a month that was already gone.
 */
const referralMonths = ref<string[]>([]);
const referralBusy = ref<"up" | "down" | null>(null);

const referralSummary = computed(() =>
  referralMonths.value.length === 0
    ? ""
    : `50% pe ${referralMonths.value.map((month) => formatMonth(month)).join(", ")}`
);

const bumpReferral = async (direction: 1 | -1, event?: MouseEvent) => {
  // The second click of a double-click is not a second press. Each press is a month, so on a fast
  // connection — the first request answered before the second click landed, the button enabled
  // again — a double-click gave the family two (end-to-end testing, 25 September 2026). A click's
  // `detail` counts the clicks in a row; a deliberate second press, a moment later, starts at 1.
  if ((event?.detail ?? 1) > 1) return;
  if (!profile.value || referralBusy.value) return;
  referralBusy.value = direction === 1 ? "up" : "down";
  const before = referralMonths.value.length;
  try {
    const reward =
      direction === 1
        ? await discountsApi.grantReferralMonth(profile.value.id)
        : await discountsApi.revokeReferralMonth(profile.value.id);
    referralMonths.value = reward.months;
    const changed = reward.months[direction === 1 ? reward.months.length - 1 : before - 1];
    success(
      direction === 1
        ? `Reducere de 50% adăugată pe ${formatMonth(changed ?? "")}.`
        : "Ultima lună de recomandare a fost scoasă."
    );
  } catch (err: unknown) {
    error(apiErrorMessage(err, "Nu am putut schimba reducerea."));
  } finally {
    referralBusy.value = null;
  }
};

/**
 * The account's gates, from `Profile.account` — present for an admin only. „Aprobă" is the same
 * `POST /users/:id/approve` the queue uses, which has always accepted a refused account.
 */
const userApi = useUserApi();
const approvalBusy = ref(false);
const account = computed(() => accountState(profile.value?.account));

const approveAccount = async () => {
  const current = profile.value?.account;
  if (!profile.value || !current || approvalBusy.value) return;
  approvalBusy.value = true;
  try {
    await userApi.approveAccount(current.userId);
    // Approving an account created from the claim link attaches it to this family.
    profile.value = {
      ...profile.value,
      hasUser: profile.value.hasUser || current.viaClaim,
      account: {
        ...current,
        approvalStatus: "APPROVED",
        approvalDecidedAt: new Date().toISOString(),
        viaClaim: false,
      },
    };
    success("Cont aprobat", "Familia a fost anunțată prin email.");
  } catch (err: unknown) {
    error(apiErrorMessage(err, "Nu am putut aproba contul."));
  } finally {
    approvalBusy.value = false;
  }
};

/**
 * Terms §14: suspend an account used against the rules, and lift it. The server closes the
 * sessions and mails the family the reason; the page only mirrors the new state.
 */
const suspensionBusy = ref(false);
const suspendOpen = ref(false);
const suspendReason = ref("");
const suspendError = ref<string | null>(null);

// A refusal about an empty reason stops being true the moment somebody types one.
watch(suspendReason, () => {
  suspendError.value = null;
});

const openSuspend = () => {
  suspendReason.value = "";
  suspendError.value = null;
  suspendOpen.value = true;
};

const suspendAccount = async () => {
  const current = profile.value?.account;
  if (!profile.value || !current || suspensionBusy.value) return;
  const reason = suspendReason.value.trim();
  if (!reason) {
    suspendError.value = "Scrie motivul: familia îl primește pe email.";
    return;
  }
  suspensionBusy.value = true;
  try {
    await userApi.suspendAccount(current.userId, reason);
    profile.value = {
      ...profile.value,
      account: { ...current, suspendedAt: new Date().toISOString(), suspensionReason: reason },
    };
    suspendOpen.value = false;
    success("Cont suspendat", "Sesiunile s-au închis, iar familia a primit motivul pe email.");
  } catch (err: unknown) {
    suspendError.value = apiErrorMessage(err, "Nu am putut suspenda contul.");
  } finally {
    suspensionBusy.value = false;
  }
};

const reactivateAccount = async () => {
  const current = profile.value?.account;
  if (!profile.value || !current || suspensionBusy.value) return;
  suspensionBusy.value = true;
  try {
    await userApi.reactivateAccount(current.userId);
    profile.value = {
      ...profile.value,
      account: { ...current, suspendedAt: null, suspensionReason: null },
    };
    success("Suspendarea a fost ridicată", "Familia a fost anunțată că se poate autentifica.");
  } catch (err: unknown) {
    error(apiErrorMessage(err, "Nu am putut ridica suspendarea."));
  } finally {
    suspensionBusy.value = false;
  }
};

/**
 * The withdrawal — E04/S5, with the term from E22/S3.
 *
 * Both the row and the terms come from the server: the due day is its arithmetic, and a second copy
 * of "twelve months" on this page would be free to disagree with the job that actually erases.
 */
const today = todayKey();
const retention = ref<RetentionRow | null>(null);
const retentionTerms = ref<RetentionTerms | null>(null);
const withdrawnOn = ref<string>(today);
const withdrawalBusy = ref(false);

const withdraw = async () => {
  if (!profile.value || withdrawalBusy.value) return;
  withdrawalBusy.value = true;
  try {
    const answer = await privacyApi.withdrawFamily(profile.value.id, withdrawnOn.value);
    retention.value = answer.row;
    success("Retragerea a fost consemnată.");
  } catch (err: unknown) {
    error(apiErrorMessage(err, "Nu am putut consemna retragerea."));
  } finally {
    withdrawalBusy.value = false;
  }
};

const reinstate = async () => {
  if (!profile.value || withdrawalBusy.value) return;
  withdrawalBusy.value = true;
  try {
    await privacyApi.reinstateFamily(profile.value.id);
    retention.value = null;
    withdrawnOn.value = today;
    success("Retragerea a fost anulată.");
  } catch (err: unknown) {
    error(apiErrorMessage(err, "Nu am putut anula retragerea."));
  } finally {
    withdrawalBusy.value = false;
  }
};

/**
 * The family's own data, from the office's side — E07/S4. The request only goes on file here; the
 * erasure is `/admin/stergeri`'s, with its thirty-day queue and its fiscal hold.
 */
const exportBusy = ref(false);
const erasureBusy = ref(false);
const erasureVia = ref<ErasureRequestChannel>("phone");
const erasureChannelItems = (
  Object.keys(ERASURE_REQUEST_CHANNEL_LABELS) as ErasureRequestChannel[]
).map((value) => ({ value, label: ERASURE_REQUEST_CHANNEL_LABELS[value] }));

const downloadExport = async () => {
  if (!profile.value || exportBusy.value) return;
  exportBusy.value = true;
  let url: string | null = null;
  try {
    const data = await privacyApi.fetchFamilyExport(profile.value.id);
    const blob = new Blob([JSON.stringify(data, null, 2)], { type: "application/json" });
    url = URL.createObjectURL(blob);
    const anchor = document.createElement("a");
    anchor.href = url;
    anchor.download = `datele-familiei-${profile.value.id}-${today}.json`;
    anchor.click();
    success("Datele familiei s-au descărcat.");
  } catch (err: unknown) {
    error(apiErrorMessage(err, "Nu am putut pregăti fișierul."));
  } finally {
    if (url) URL.revokeObjectURL(url);
    exportBusy.value = false;
  }
};

const recordErasure = async () => {
  if (!profile.value || erasureBusy.value) return;
  erasureBusy.value = true;
  try {
    const answer = await privacyApi.recordErasureRequest(profile.value.id, erasureVia.value);
    profile.value = { ...profile.value, erasureRequestedAt: answer.requestedAt };
    success("Cererea de ștergere a fost consemnată.", "Familia apare acum în lista de ștergeri.");
  } catch (err: unknown) {
    error(apiErrorMessage(err, "Nu am putut consemna cererea."));
  } finally {
    erasureBusy.value = false;
  }
};

const withdrawErasureRequest = async () => {
  if (!profile.value || erasureBusy.value) return;
  erasureBusy.value = true;
  try {
    await privacyApi.withdrawErasureForFamily(profile.value.id);
    profile.value = { ...profile.value, erasureRequestedAt: null };
    success("Cererea de ștergere a fost retrasă.");
  } catch (err: unknown) {
    error(apiErrorMessage(err, "Nu am putut retrage cererea."));
  } finally {
    erasureBusy.value = false;
  }
};

/**
 * The consents, child by child — E07/S2. The office records what a family signed on paper and
 * withdraws what a family asked on the phone; the family is written to either way, by the server.
 */
const consents = ref<FamilyConsents | null>(null);
const consentsError = ref<string | null>(null);
const consentConfirmOpen = ref(false);
const consentAction = ref<"grant" | "revoke">("grant");
const consentChild = ref<ChildConsents | null>(null);
const consentBusy = ref(false);

const askConsent = (child: ChildConsents, action: "grant" | "revoke") => {
  consentChild.value = child;
  consentAction.value = action;
  consentConfirmOpen.value = true;
};

const confirmConsent = async () => {
  const child = consentChild.value;
  if (!child || consentBusy.value) return;
  const action = consentAction.value;
  consentBusy.value = true;
  try {
    const updated =
      action === "grant"
        ? await privacyApi.grantConsent(child.childId)
        : await privacyApi.revokeConsent(child.childId);
    if (consents.value) {
      consents.value = {
        ...consents.value,
        children: consents.value.children.map((entry) =>
          entry.childId === updated.childId ? updated : entry
        ),
      };
    }
    consentConfirmOpen.value = false;
    success(
      action === "grant" ? "Acordul a fost consemnat." : "Acordul a fost retras.",
      action === "grant"
        ? "Familia primește confirmarea pe email."
        : "Familia și biroul primesc câte un email."
    );
  } catch (err: unknown) {
    error(apiErrorMessage(err, "Nu am putut salva acordul."));
  } finally {
    consentBusy.value = false;
  }
};

/**
 * The family, and the two ways it can fail to arrive.
 *
 * The fetch used to have no `catch` and the template no `v-else`, so a failed request left the
 * page blank — permanently, and identically to a family that does not exist. Both are now said
 * out loud, and they are said differently: a 404 is an answer, an unreachable API is not.
 */
const load = async () => {
  loading.value = true;
  loadError.value = null;
  try {
    profile.value = (await profileApi.fetchProfile(route.params.profileId as string))[0] || null;
  } catch (err: unknown) {
    profile.value = null;
    loadError.value = apiErrorMessage(err, "Nu am putut încărca familia.");
    return;
  } finally {
    loading.value = false;
  }
  if (!profile.value) return;
  void loadOwed();
  try {
    referralMonths.value = (await discountsApi.fetchReferralReward(profile.value.id)).months;
  } catch {
    // The reward is a detail on a page about a family; failing to read it leaves the control at
    // zero rather than replacing the profile with an error.
    referralMonths.value = [];
  }
  try {
    const answer = await privacyApi.fetchFamilyRetention(profile.value.id);
    retention.value = answer.row;
    retentionTerms.value = answer.terms;
  } catch {
    // Same judgement as the reward: without the answer the card is left out, rather than offering
    // a withdrawal on a page that could not say whether one is already recorded.
    retentionTerms.value = null;
  }
  consentsError.value = null;
  try {
    consents.value = await privacyApi.fetchFamilyConsents(profile.value.id);
  } catch (err: unknown) {
    // Said, not hidden: a consents card that silently vanished would read as a family with no
    // children to ask about, and "may we use this work" is the question it exists to answer.
    consents.value = null;
    consentsError.value = apiErrorMessage(err, "Nu am putut încărca acordurile.");
  }
};

onMounted(load);
definePageMeta({
  layout: "dashboard" as any,
  middleware: "admin-check" as any,
  title: "Familie",
});

function formatDate(dateString: string): string {
  return new Date(dateString).toLocaleDateString("ro-RO", {
    year: "numeric",
    month: "long",
    day: "numeric",
  });
}
</script>
