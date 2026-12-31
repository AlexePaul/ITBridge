<template>
  <!--
    The sidebar's width and collapsed state live in the browser's local storage, under
    `dashboard-sidebar-admin`, not in a cookie: Nuxt UI's default wrote a sixth cookie the cookie
    policy does not list (§2), and one that would travel with every request for nothing.
  -->
  <!-- The app reaches the edges of the screen, so it keeps clear of the notch and the rounded corners
       itself; the menu below does the same for the white line. `min-h-0` lets the panel give up that
       room instead of pushing the menu off the bottom. -->
  <UDashboardGroup
    storage="local"
    class="pt-[env(safe-area-inset-top)] pr-[env(safe-area-inset-right)] pl-[env(safe-area-inset-left)]"
  >
    <UDashboardSidebar id="admin" collapsible class="border-r bg-transparent">
      <template #header="{ collapsed }">
        <NuxtLink to="/admin/dashboard" class="font-bold text-lg text-highlighted">
          {{ collapsed ? "IT" : "IT Bridge School" }}
        </NuxtLink>
      </template>
      <template #default="{ collapsed }">
        <UNavigationMenu
          :items="menuItems"
          :collapsed="collapsed"
          orientation="vertical"
          class="mt-3"
          :ui="{ link: 'min-h-11 text-base', linkLeadingIcon: 'size-5' }"
        />
      </template>
      <template #footer="{ collapsed }">
        <div class="flex w-full flex-col gap-1">
          <AdminInstallApp v-if="staff && !collapsed" />
          <!-- With the menu, not in every screen's header: it is pressed once a week at most. -->
          <UButton
            icon="i-lucide-log-out"
            :label="collapsed ? undefined : 'Ieșire'"
            aria-label="Ieșire"
            color="neutral"
            variant="ghost"
            class="min-h-11"
            :class="collapsed && 'justify-center'"
            @click="handleLogout"
          />
        </div>
      </template>
    </UDashboardSidebar>
    <UDashboardPanel :ui="{ root: 'min-h-0' }">
      <template #header>
        <!-- The section's screens. A section of one screen has no bar at all: its name is the heading
             right under it, and saying it twice took a fifth of a phone. -->
        <header
          v-if="section.tabs.length > 0 || showLocations"
          class="flex min-h-14 shrink-0 items-stretch justify-between gap-3 border-b border-default px-2 sm:px-6 lg:min-h-(--ui-header-height)"
        >
          <nav
            v-if="section.tabs.length > 0"
            :aria-label="section.label"
            class="flex min-w-0 overflow-x-auto [scrollbar-width:none]"
          >
            <NuxtLink
              v-for="tab in section.tabs"
              :key="tab.to"
              :to="tab.to"
              class="inline-flex min-h-11 shrink-0 items-center border-b-2 px-3 text-base transition-colors"
              :class="
                tab.to === activeTab
                  ? 'border-primary font-semibold text-highlighted'
                  : 'border-transparent text-muted hover:text-default'
              "
              :aria-current="tab.to === activeTab ? 'page' : undefined"
            >
              {{ tab.label }}
            </NuxtLink>
          </nav>
          <!-- Only where it filters something, and only when there are two addresses to choose
               from. -->
          <LocationSwitcher v-if="showLocations" class="ml-auto shrink-0 self-center" />
        </header>
      </template>
      <template #body>
        <UTheme :ui="officeUi">
          <slot />
        </UTheme>
      </template>
      <template #footer>
        <!-- The whole menu of a phone, under the thumb: no drawer to open first. -->
        <nav
          v-if="staff"
          aria-label="Meniu"
          class="grid shrink-0 grid-cols-5 border-t border-default bg-default pb-[env(safe-area-inset-bottom)] lg:hidden"
        >
          <NuxtLink
            v-for="item in menuItems"
            :key="item.to"
            :to="item.to"
            class="relative flex min-h-15 flex-col items-center justify-center gap-1 text-xs"
            :class="item.active ? 'font-semibold text-primary' : 'font-medium text-muted'"
            :aria-current="item.active ? 'page' : undefined"
          >
            <UIcon :name="item.icon" class="size-6" aria-hidden="true" />
            {{ item.label }}
            <span
              v-if="item.badge"
              class="absolute left-1/2 top-1 ml-1.5 min-w-5 rounded-full px-1.5 text-center text-xs font-semibold leading-5 tabular-nums text-inverted"
              :class="item.badge.color === 'warning' ? 'bg-warning' : 'bg-inverted'"
              >{{ item.badge.label }}</span
            >
          </NuxtLink>
        </nav>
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
import { useFamilyMailStore } from "~/stores/familyMailStore";
import { useSystemApi } from "~/composables/api/useSystemApi";
import { useErrorsApi } from "~/composables/api/useErrorsApi";
import { useAttendanceApi } from "~/composables/api/useAttendanceApi";
import { ADMIN_SECTIONS, activeTabOf, sectionOf } from "~/composables/useAdminNav";
import { isStaff } from "~/composables/useTeachers";
import { useLocationStore } from "~/stores/locationStore";
import { computed } from "vue";
import { useRoute, useSeoMeta } from "#imports";

useAppViewport();
// The office's own look: see `assets/css/office.css`.
useHead({ htmlAttrs: { class: "office" } });

const { handleLogout } = useLogout();

const userStore = useUserStore();
const staff = isStaff(userStore.user?.role);
const route = useRoute();
const locationStore = useLocationStore();

/**
 * Whether this page filters on the location selection (E08 S4): the groups, the children, the two
 * attendance lists and a new group's room. Every other admin page shows both locations — money is
 * the family's, not an address's — and offers no filter that would change nothing. A page that
 * starts filtering declares `locationScoped: true` in its `definePageMeta`.
 */
const locationScoped = computed(
  () => (route.meta as { locationScoped?: boolean }).locationScoped === true
);
const showLocations = computed(
  () => staff && locationScoped.value && locationStore.locations.length > 1
);

/** Every button of the office is a thumb's size on a phone, without each screen having to say so. */
const officeUi = { button: { base: "max-lg:min-h-11" } };

const section = computed(() => sectionOf(route.path));
const activeTab = computed(() => activeTabOf(section.value, route.path));

const pageTitle = computed(() => {
  const title = (route.meta as any)?.title;
  return title || "Acasă";
});

useHead(() => ({
  title: pageTitle.value,
  titleTemplate: "%s | IT Bridge School",
}));

// These screens are behind a login; nothing in them belongs in a search index.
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
const familyMail = useFamilyMailStore();

// Loaded once, here, rather than in each admin page: the switcher lives in this layout and the
// pages that filter on the selection need the list before their first render.
if (staff) {
  const locationsApi = useLocationsApi();
  const roomsApi = useRoomsApi();
  const projectsApi = useProjectsApi();
  const attendanceApi = useAttendanceApi();
  const errorsApi = useErrorsApi();
  const systemApi = useSystemApi();
  // Whether families are emailed at all: what a screen says after moving a child depends on it. Asked
  // again when the app comes back to the front, because the installed one stays open for days.
  const readFamilyMail = () =>
    systemApi
      .fetchSystemStatus()
      .then(({ mail }) => familyMail.setFrom(mail))
      .catch(() => {
        // The screens then ask the office to write on WhatsApp, which costs a family nothing.
      });
  const readFamilyMailWhenVisible = () => {
    if (document.visibilityState === "visible") void readFamilyMail();
  };
  onUnmounted(() => document.removeEventListener("visibilitychange", readFamilyMailWhenVisible));
  onMounted(async () => {
    void readFamilyMail();
    document.addEventListener("visibilitychange", readFamilyMailWhenVisible);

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
 * The five entries, with the two figures that are about somebody waiting: a child to move to
 * another class on „Grupe", and on „Mai multe" the projects to send and the open errors. No
 * badge at zero — one that is always there is furniture.
 */
const menuItems = computed(() => {
  if (!staff) return [];
  const counts: Partial<Record<string, { total: number; urgent: boolean }>> = {
    grupe: { total: unplacedAbsences.total, urgent: unplacedAbsences.slipping > 0 },
    "mai-multe": {
      total: pendingProjects.total + errorReports.open,
      urgent: errorReports.open > 0 || pendingProjects.stale,
    },
  };
  return ADMIN_SECTIONS.map((entry) => {
    const count = counts[entry.key];
    return {
      label: entry.label,
      icon: entry.icon,
      to: entry.to,
      active: section.value.key === entry.key,
      badge:
        count && count.total > 0
          ? {
              label: String(count.total),
              color: count.urgent ? ("warning" as const) : ("neutral" as const),
              variant: "subtle" as const,
            }
          : undefined,
    };
  });
});
</script>
