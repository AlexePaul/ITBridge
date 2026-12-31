<template>
  <AdminPage title="Azi" :subtitle="todayLabel">
    <AdminLoading v-if="loading" />
    <AdminError v-else-if="loadError" :message="loadError" @retry="load" />

    <template v-else-if="overview">
      <AdminPushCard nudge />

      <!-- What is on today beside what waits for somebody: two lists on a desk, one after the other
           on a phone. -->
      <div class="grid items-start gap-8 lg:grid-cols-2">
        <div class="space-y-8">
          <section class="space-y-3" aria-labelledby="today-heading">
            <h2 id="today-heading" class="text-lg font-semibold">Orele de azi</h2>
            <p v-if="overview.today.total === 0" class="text-muted">Azi nu e nicio oră.</p>
            <ul
              v-else
              class="divide-y divide-default overflow-hidden rounded-lg border border-default bg-default"
            >
              <li v-for="session in overview.today.sessions" :key="session.id">
                <NuxtLink
                  :to="registerLink(session.id, overview.date)"
                  class="flex min-h-16 items-center gap-4 px-4 py-3 transition-colors hover:bg-elevated"
                >
                  <span class="text-lg font-semibold tabular-nums">{{
                    session.startTime.slice(0, 5)
                  }}</span>
                  <span class="min-w-0 flex-1">
                    <span class="block truncate font-medium">{{ session.groupName }}</span>
                    <span
                      v-if="session.locationName || session.teacherName"
                      class="block truncate text-sm text-muted"
                      >{{
                        [session.teacherName, session.locationName].filter(Boolean).join(" · ")
                      }}</span
                    >
                  </span>
                  <!-- The state only once there is one: a class still ahead has nothing to say. -->
                  <span
                    v-if="session.finished"
                    class="flex shrink-0 items-center gap-1 text-sm font-medium text-success"
                  >
                    <UIcon name="i-lucide-check" class="size-4" />
                    Făcută
                  </span>
                  <span
                    v-else-if="session.marked"
                    class="shrink-0 text-sm font-medium text-warning"
                  >
                    Neterminată
                  </span>
                  <span
                    v-else-if="classHasStarted(session.startTime)"
                    class="shrink-0 text-sm font-medium text-primary"
                  >
                    Fă prezența
                  </span>
                  <UIcon name="i-lucide-chevron-right" class="size-5 shrink-0 text-muted" />
                </NuxtLink>
              </li>
            </ul>
          </section>

          <!-- Each class by name, one tap from its register: a number would have to be opened first to
           learn which class it is about. -->
          <section v-if="missing.length > 0" class="space-y-3" aria-labelledby="missing-heading">
            <h2 id="missing-heading" class="text-lg font-semibold">Prezențe nefăcute</h2>
            <ul
              class="divide-y divide-default overflow-hidden rounded-lg border border-default bg-default"
            >
              <li v-for="row in shownMissing" :key="row.sessionId">
                <NuxtLink
                  :to="registerLink(row.sessionId, row.date)"
                  class="flex min-h-14 items-center gap-4 px-4 py-3 transition-colors hover:bg-elevated"
                >
                  <span class="min-w-0 flex-1">
                    <span class="block truncate font-medium">{{ row.groupName }}</span>
                    <span class="block text-sm text-muted">{{
                      classMoment(row.date, row.startTime)
                    }}</span>
                  </span>
                  <UIcon name="i-lucide-chevron-right" class="size-5 shrink-0 text-muted" />
                </NuxtLink>
              </li>
            </ul>
            <UButton
              v-if="missing.length > shownMissing.length"
              color="neutral"
              variant="ghost"
              class="min-h-11"
              @click="showAll = true"
            >
              Arată toate cele {{ missing.length }}
            </UButton>
          </section>
        </div>

        <section v-if="todo.length > 0" class="space-y-3" aria-labelledby="todo-heading">
          <h2 id="todo-heading" class="text-lg font-semibold">De făcut</h2>
          <ul
            class="divide-y divide-default overflow-hidden rounded-lg border border-default bg-default"
          >
            <li v-for="row in todo" :key="row.key">
              <NuxtLink
                :to="row.to"
                class="flex min-h-14 items-center gap-4 px-4 py-3 transition-colors hover:bg-elevated"
              >
                <UIcon :name="row.icon" class="size-5 shrink-0 text-primary" />
                <span class="min-w-0 flex-1">
                  <span class="block font-medium">{{ row.title }}</span>
                  <span v-if="row.note" class="block text-sm text-muted">{{ row.note }}</span>
                </span>
                <UIcon name="i-lucide-chevron-right" class="size-5 shrink-0 text-muted" />
              </NuxtLink>
            </li>
          </ul>
        </section>

        <p v-else-if="missing.length === 0" class="flex items-center gap-2 text-muted">
          <UIcon name="i-lucide-circle-check" class="size-5 text-success" />
          Nimic altceva de făcut.
        </p>
      </div>
    </template>
  </AdminPage>
</template>

<script setup lang="ts">
import { apiErrorMessage } from "~/composables/useApiError";
import { useClassSessionsApi } from "~/composables/api/useClassSessionsApi";
import { useInvoiceApi } from "~/composables/api/useInvoiceApi";
import { useOverviewApi } from "~/composables/api/useOverviewApi";
import { useSmartBillClientsApi } from "~/composables/api/useSmartBillClientsApi";
import { formatDateKey } from "~/composables/useAdminFormat";
import { shiftDay } from "~/composables/useRegisterDay";
import {
  classMoment,
  classHasStarted,
  missingRegisters,
  registerLink,
  todoRows,
  type MissingRegister,
} from "~/composables/useToday";
import { weekdayNameOf } from "~/composables/useUtils";
import { useErrorReportsStore } from "~/stores/errorReportsStore";
import { useUnplacedAbsencesStore } from "~/stores/unplacedAbsencesStore";
import type { AutoInvoicingStatus } from "~/types/invoice.types";
import type { Overview } from "~/types/overview.types";

/**
 * The first screen: today's classes, the registers left behind, and what waits for somebody.
 * Every row opens the thing it names, and nothing is listed that needs no action. Each number is
 * asked of the service that owns its question (E21), never counted here.
 */
definePageMeta({
  layout: "dashboard" as any,
  middleware: "admin-check" as any,
  title: "Azi",
});

const overviewApi = useOverviewApi();
const classSessionsApi = useClassSessionsApi();
const invoiceApi = useInvoiceApi();
const smartBillClientsApi = useSmartBillClientsApi();
const errorReports = useErrorReportsStore();
const unplacedAbsences = useUnplacedAbsencesStore();

const loading = ref(true);
const loadError = ref("");
const overview = ref<Overview | null>(null);
const lastWeek = ref<MissingRegister[]>([]);
const automation = ref<AutoInvoicingStatus | null>(null);
const clientsToAdd = ref(0);
const showAll = ref(false);

const todayLabel = computed(() =>
  overview.value
    ? `${weekdayNameOf(overview.value.date)}, ${formatDateKey(overview.value.date)}`
    : ""
);

const missing = computed(() =>
  missingRegisters(
    overview.value?.unfinishedRegisters ?? [],
    lastWeek.value,
    automation.value?.state === "held" ? automation.value.unmarked : []
  )
);
const shownMissing = computed(() => (showAll.value ? missing.value : missing.value.slice(0, 5)));

const todo = computed(() =>
  overview.value
    ? todoRows(overview.value, {
        automation: automation.value,
        openErrors: errorReports.open,
        absencesToPlace: unplacedAbsences.total,
        clientsToAdd: clientsToAdd.value,
      })
    : []
);

const load = async () => {
  loading.value = true;
  loadError.value = "";
  try {
    const answer = await overviewApi.fetchOverview();
    const [sessions, invoices, withoutClient] = await Promise.all([
      classSessionsApi.fetchUnmarkedSessions({
        dateFrom: shiftDay(answer.date, -7),
        dateTo: shiftDay(answer.date, -1),
      }),
      // The month's sheet is a detail here; the classes of the day are not worth losing over it.
      invoiceApi.fetchAutomation().catch(() => null),
      smartBillClientsApi.fetchMissing().catch(() => []),
    ]);
    lastWeek.value = sessions.map((session) => ({
      sessionId: session.id,
      groupName: session.group.name,
      date: session.date,
      startTime: session.startTime,
    }));
    automation.value = invoices;
    clientsToAdd.value = withoutClient.length;
    overview.value = answer;
  } catch (err: unknown) {
    loadError.value = apiErrorMessage(err, "Nu am putut încărca ziua de azi.");
  } finally {
    loading.value = false;
  }
};

onMounted(load);
</script>
