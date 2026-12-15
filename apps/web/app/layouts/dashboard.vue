<template>
  <!--
    The sidebar's width and collapsed state live in the browser's local storage, under
    `dashboard-sidebar-admin`, not in a cookie: Nuxt UI's default wrote a sixth cookie the cookie
    policy does not list (§2), and one that would travel with every request for nothing.
  -->
  <UDashboardGroup storage="local">
    <UDashboardSidebar id="admin" collapsible class="border-r">
      <template #header>
        <NuxtLink to="/admin/dashboard" class="font-bold text-lg text-highlighted">
          IT Bridge School
        </NuxtLink>
      </template>
      <UNavigationMenu :items="navigationItems" orientation="vertical" class="mt-3" />
      <template v-if="isAdmin" #footer="{ collapsed }">
        <AdminInstallApp v-if="!collapsed" />
      </template>
    </UDashboardSidebar>
    <UDashboardPanel>
      <template #header>
        <!-- On a phone this button is the only route to every other screen, so it gets a thumb's
             worth of surface (44px) rather than the 32px default. -->
        <UDashboardNavbar :title="pageTitle" class="border-b" :ui="{ toggle: 'size-11' }">
          <!-- E18/S7. `min-w-0` is the whole fix, and it is not cosmetic: without it this group
               keeps its content's intrinsic width, and on a 390px phone it grew back over the
               menu button in the leading slot — leaving a 10px strip of it tappable, so a tap on
               the hamburger opened the location filter instead. The menu is the only way to
               anywhere on a phone. The username goes with it under `sm`: on a phone it is the
               least useful thing in the bar and the most expensive. -->
          <template #right>
            <div class="flex min-w-0 items-center gap-2 sm:gap-3">
              <LocationSwitcher v-if="isAdmin && locationScoped" class="min-w-0 shrink" />
              <span
                v-else-if="isAdmin"
                class="hidden items-center gap-1 text-sm text-muted sm:inline-flex"
                title="Pagina asta arată ambele locații: nu se filtrează după locație."
              >
                <UIcon name="i-lucide-map-pin" class="size-4" aria-hidden="true" />
                Toate locațiile
              </span>
              <span v-if="user" class="hidden truncate sm:inline">{{ user.username }}</span>
              <UButton
                label="Ieșire"
                size="md"
                color="primary"
                variant="outline"
                class="min-h-11 shrink-0"
                @click="handleLogout"
              />
            </div>
          </template>
        </UDashboardNavbar>
      </template>
      <!--
        Admin only, since E18/S4. The parent portal has its own shell — `layouts/portal.vue` — so the
        two account-gate and unpaid-invoice notices that used to sit here have gone with it: they were
        `!isAdmin` blocks in a layout no parent reaches any more. They live on Acasă now, where a
        parent can act on them.
      -->
      <template #body>
        <slot />
      </template>
    </UDashboardPanel>
  </UDashboardGroup>
</template>
<script setup lang="ts">
import { useLogout } from "~/composables/useLogout";
import { useUserStore } from "~/stores/userStore";
import { useLocationsApi } from "~/composables/api/useLocationsApi";
import { useRoomsApi } from "~/composables/api/useRoomsApi";
import { useProjectsApi } from "~/composables/api/useProjectsApi";
import { usePendingProjectsStore } from "~/stores/pendingProjectsStore";
import { useUnplacedAbsencesStore } from "~/stores/unplacedAbsencesStore";
import { useErrorReportsStore } from "~/stores/errorReportsStore";
import { useErrorsApi } from "~/composables/api/useErrorsApi";
import { useAttendanceApi } from "~/composables/api/useAttendanceApi";
import { computed } from "vue";
import { useRoute, useSeoMeta } from "#imports";

const { user } = useUserStore();
const { handleLogout } = useLogout();

const userStore = useUserStore();
const isAdmin = userStore.user?.role === "ADMIN";
const route = useRoute();
const onAppHost = useAppHost();

/**
 * Whether this page filters on the location selection (E08 S4): the groups, the children, the two
 * attendance lists and a new group's room. Every other admin page shows both locations — money is
 * the family's, not an address's — and until 27 September 2026 the switcher sat on those pages too,
 * set to one location over a screen that still counted both. The header now says "Toate locațiile"
 * there instead of offering a filter that changes nothing. A page that starts filtering declares
 * `locationScoped: true` in its `definePageMeta`.
 */
const locationScoped = computed(
  () => (route.meta as { locationScoped?: boolean }).locationScoped === true
);

const pageTitle = computed(() => {
  const title = (route.meta as any)?.title;
  return title || "Acasă";
});

useHead(() => ({
  title: pageTitle.value,
  titleTemplate: "%s | IT Bridge School",
}));

// The portal is behind a login; nothing in it belongs in a search index.
useSeoMeta({ robots: "noindex, nofollow" });

/*
 * The admin area installs as its own app: its manifest opens on the dashboard, not on the public
 * home page, and replaces the site's (same `key`). The service worker is registered here, scoped
 * to `/admin/`, so no public page is ever controlled by it — see `public/sw.js`.
 */
useHead({
  link: [{ key: "manifest", rel: "manifest", href: "/admin.webmanifest" }],
  meta: [
    { name: "mobile-web-app-capable", content: "yes" },
    { name: "apple-mobile-web-app-title", content: "ITBridge" },
  ],
});

onMounted(() => {
  if (!("serviceWorker" in navigator)) return;
  // A browser that refuses the worker still runs the app; it just opens from the network.
  navigator.serviceWorker.register("/sw.js", { scope: "/admin/" }).catch(() => {});
  // The register is the screen opened in a classroom, so its code is fetched — and kept by the
  // worker — while there is still a connection to fetch it over.
  void preloadRouteComponents("/admin/attendance/azi").catch(() => {});
});

const pendingProjects = usePendingProjectsStore();
const unplacedAbsences = useUnplacedAbsencesStore();
const errorReports = useErrorReportsStore();

// Loaded once, here, rather than in each admin page: the switcher lives in this layout and the
// pages that filter on the selection need the list before their first render.
if (isAdmin) {
  const locationsApi = useLocationsApi();
  const roomsApi = useRoomsApi();
  const projectsApi = useProjectsApi();
  const attendanceApi = useAttendanceApi();
  const errorsApi = useErrorsApi();
  onMounted(async () => {
    // E12/S4. The same argument as the projects figure below: the office's Monday list is only a
    // list if somebody opens it, and the child who falls through is the one nobody was reminded of.
    //
    // Started here, before the awaits, rather than in sequence after them. `/admin/absente` asks
    // for this same list in its own `load()` on the same paint, and `useAttendanceApi` collapses
    // two callers into one request — but only while both are still in flight. Sequenced third, as
    // it was, this one always went out after the screen's had already come back, so the office's
    // screen fetched the list twice on every cold open. The `catch` is attached now rather than at
    // the `await` below, so a failure is never an unhandled rejection in between.
    const unplaced = attendanceApi.fetchUnplacedAbsences().catch(() => {
      // No badge. The screen itself still shows the list, with its own error state.
    });
    // E06 S1: the faults nobody has marked fixed. The same argument again — the record exists so
    // the office hears of a 500 before a family rings, and a list nobody opens does not do that.
    const errors = errorsApi
      .fetchErrorSummary()
      .then((summary) => errorReports.setOpen(summary.open))
      .catch(() => {
        // No badge; the screen shows its own error state.
      });

    try {
      await Promise.all([locationsApi.fetchLocations(), roomsApi.fetchRooms()]);
    } catch {
      // The switcher then offers only "Toate locațiile", which is the honest thing to show when
      // the list could not be loaded — and no page below is left waiting on it.
    }
    try {
      // E17/S8. Loaded here rather than on the projects screen, because the point of the figure is
      // that it is visible from the menu on every admin screen: the risk of a button is that nobody
      // presses it, and a count you have to navigate to does not mitigate that.
      pendingProjects.set(await projectsApi.fetchPendingProjects());
    } catch {
      // No badge, then. An absent badge reads as "nothing waiting", which is a wrong answer — but
      // a layout that refuses to render over it would be a worse one, and the projects screen still
      // shows the backlog to anybody who opens it.
    }
    await Promise.all([unplaced, errors]);
  });
}

/**
 * The menu, in groups — E18/S5.
 *
 * It was twenty-five flat entries in the order the epics happened to deliver them, so finding
 * anything meant reading the whole list: "Restanțe" sat between "Plăți" and "Reduceri" only because
 * E16 came after E15. Grouped, the same twenty-five are six short lists a reader scans by heading,
 * and the heading is usually enough — somebody looking for money stops at "Bani" without reading
 * the other nineteen labels.
 *
 * The order inside a group is the order of the working day, not the alphabet: today's register
 * before the timetable it came from, issuing before chasing. `UNavigationMenu` renders an array of
 * arrays as separated groups and `type: "label"` as the heading.
 *
 * The two public links move to the bottom. They were first, which meant the two entries an admin
 * never needs were the two they read first, every time.
 */
const navigationItems = computed(() => {
  // On the app's own host the site is another address, so its links leave the app.
  const site = onAppHost ? String(useRuntimeConfig().public.siteUrl) : "";
  const outside = onAppHost ? { target: "_blank" } : {};
  const siteGroup = [
    { type: "label" as const, label: "Site" },
    { label: "Acasă", to: `${site}/`, icon: "i-lucide-home", ...outside },
    { label: "Contact", to: `${site}/contact`, icon: "i-lucide-mail", ...outside },
  ];

  // Only an admin reaches this layout now; a parent is on `layouts/portal.vue` (S4). The branch is
  // kept rather than assumed away, so a page that lands here without the role still gets a usable
  // menu instead of the whole admin area.
  if (!isAdmin) {
    return [siteGroup];
  }

  return [
    [
      { label: "Tablou de bord", to: "/admin/dashboard", icon: "i-lucide-layout-dashboard" },
      { label: "Rapoarte", to: "/admin/rapoarte", icon: "i-lucide-chart-bar" },
    ],
    [
      { type: "label" as const, label: "Zi de zi" },
      { label: "Prezența de azi", to: "/admin/attendance/azi", icon: "i-lucide-smartphone" },
      { label: "Orarul", to: "/admin/orar", icon: "i-lucide-calendar-clock" },
      {
        label: "Absențe anunțate",
        to: "/admin/absente",
        icon: "i-lucide-user-x",
        // Same rule as the projects badge below: only when there is somebody to move, and
        // warning-coloured once a child announced in time has reached the day of the missed
        // class with no move recorded (E12/S4).
        ...(unplacedAbsences.total > 0
          ? {
              badge: {
                label: String(unplacedAbsences.total),
                color: unplacedAbsences.slipping > 0 ? ("warning" as const) : ("neutral" as const),
                variant: "subtle" as const,
              },
            }
          : {}),
      },
      { label: "Prezență", to: "/admin/attendance", icon: "i-lucide-check-square" },
      { label: "Calendar școlar", to: "/admin/calendar", icon: "i-lucide-calendar-x" },
    ],
    [
      { type: "label" as const, label: "Familii" },
      // E20/S3, first in its group: a family who came to a trial and was never rung back is the
      // most expensive thing the school can lose, and the point of the screen is that somebody
      // sees it without navigating to it.
      { label: "Cereri și probe", to: "/admin/leads", icon: "i-lucide-inbox" },
      { label: "Conturi în așteptare", to: "/admin/approvals", icon: "i-lucide-user-check" },
      // E07/S8: the active enrolments the office has no signed paper for. A list, so that
      // "a semnat familia X?" is not answered from a binder at the wrong moment.
      { label: "Contracte nesemnate", to: "/admin/contracte", icon: "i-lucide-file-signature" },
      // E07/S4. A family asks from the portal; the law gives thirty days. The screen exists because
      // a request nobody sees is a term nobody meets.
      { label: "Cereri de ștergere", to: "/admin/stergeri", icon: "i-lucide-trash-2" },
      { label: "Profiluri", to: "/admin/profiles", icon: "i-lucide-users" },
      { label: "Copii", to: "/admin/children", icon: "i-lucide-baby" },
    ],
    [
      { type: "label" as const, label: "Grupe și săli" },
      { label: "Grupe", to: "/admin/groups", icon: "i-lucide-users-round" },
      { label: "Formarea grupelor", to: "/admin/formare", icon: "i-lucide-user-plus" },
      { label: "Locații și săli", to: "/admin/locations", icon: "i-lucide-map-pin" },
    ],
    [
      { type: "label" as const, label: "Bani" },
      { label: "Emitere facturi", to: "/admin/invoices/emitere", icon: "i-lucide-file-plus" },
      { label: "Facturi", to: "/admin/invoices", icon: "i-lucide-notebook-pen" },
      { label: "Plăți", to: "/admin/payments", icon: "i-lucide-wallet" },
      { label: "Restanțe", to: "/admin/restante", icon: "i-lucide-alert-circle" },
      // E16/S8: the bank statement and SmartBill, each held against the platform's own records.
      { label: "Reconciliere", to: "/admin/reconciliere", icon: "i-lucide-scale" },
      { label: "Reduceri", to: "/admin/reduceri", icon: "i-lucide-percent" },
    ],
    [
      { type: "label" as const, label: "Comunicare" },
      {
        label: "Proiecte",
        to: "/admin/proiecte",
        icon: "i-lucide-sparkles",
        // Only when there is something to say. A badge reading "0" is furniture; one that appears
        // only when documents are waiting is a signal, and it turns warning-coloured once the
        // oldest of them has waited past the line the API publishes.
        ...(pendingProjects.total > 0
          ? {
              badge: {
                label: String(pendingProjects.total),
                color: pendingProjects.stale ? ("warning" as const) : ("neutral" as const),
                variant: "subtle" as const,
              },
            }
          : {}),
      },
      // E07/S2: the children whose work may appear in the school's materials. Next to the projects,
      // because this is what somebody reads before one of those goes on the site.
      { label: "Acorduri pentru lucrări", to: "/admin/acorduri", icon: "i-lucide-image" },
      { label: "Anunțuri", to: "/admin/anunturi", icon: "i-lucide-megaphone" },
      { label: "Livrări", to: "/admin/livrari", icon: "i-lucide-send" },
      { label: "Șabloane de email", to: "/admin/emailuri", icon: "i-lucide-mail" },
    ],
    [
      { type: "label" as const, label: "Sistem" },
      {
        label: "Erori",
        to: "/admin/erori",
        icon: "i-lucide-bug",
        // E06 S1. Only when something is open, and always error-coloured: a fault nobody has
        // marked fixed is the one thing on this menu that is never routine.
        ...(errorReports.open > 0
          ? {
              badge: {
                label: String(errorReports.open),
                color: "error" as const,
                variant: "subtle" as const,
              },
            }
          : {}),
      },
      // How this backend is configured, read on the server: a stage labelled production or with no
      // SITE_URL shows up here before it shows up in an inbox.
      { label: "Starea platformei", to: "/admin/sistem", icon: "i-lucide-activity" },
    ],
    siteGroup,
  ];
});
</script>
