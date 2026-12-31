<template>
  <AdminPage title="Mai multe">
    <ul>
      <li v-for="link in moreLinks" :key="link.to" class="sheet-row overflow-hidden">
        <NuxtLink
          :to="link.to"
          class="flex min-h-16 items-center gap-4 px-4 py-3 transition-colors hover:bg-elevated"
        >
          <UIcon :name="link.icon!" class="size-6 shrink-0 text-primary" />
          <span class="min-w-0 flex-1">
            <span class="block font-medium">{{ link.label }}</span>
            <span class="block text-sm text-muted">{{ link.hint }}</span>
          </span>
          <UBadge
            v-if="link.to === '/admin/proiecte' && pendingProjects.total > 0"
            variant="subtle"
          >
            {{ pendingProjects.total }}
          </UBadge>
          <UIcon name="i-lucide-chevron-right" class="size-5 shrink-0 text-muted" />
        </NuxtLink>
      </li>
    </ul>

    <AdminPushCard />
    <AdminInstallApp class="lg:hidden" />

    <AdminAdvanced
      v-model:open="advancedOpen"
      hint="Reduceri, extras bancar, probe, contracte, emailuri, sistem"
    >
      <div class="grid gap-6 sm:grid-cols-2">
        <section v-for="group in ADVANCED_LINKS" :key="group.label">
          <h2 class="mb-1 text-sm font-semibold text-muted">{{ group.label }}</h2>
          <ul>
            <li v-for="link in group.links" :key="link.to">
              <NuxtLink
                :to="link.to"
                class="-mx-2 flex min-h-11 items-center gap-3 rounded-md px-2 transition-colors hover:bg-elevated"
              >
                <UIcon :name="link.icon!" class="size-5 shrink-0 text-muted" />
                {{ link.label }}
                <UBadge
                  v-if="link.to === '/admin/erori' && errorReports.open > 0"
                  color="error"
                  variant="subtle"
                >
                  {{ errorReports.open }}
                </UBadge>
              </NuxtLink>
            </li>
          </ul>
        </section>
      </div>
    </AdminAdvanced>

    <!-- A desk has it under the menu. -->
    <UButton
      icon="i-lucide-log-out"
      color="neutral"
      variant="ghost"
      class="min-h-11 lg:hidden"
      @click="handleLogout"
    >
      Ieșire
    </UButton>
  </AdminPage>
</template>

<script setup lang="ts">
import { ADVANCED_LINKS, MORE_LINKS } from "~/composables/useAdminNav";
import { useErrorReportsStore } from "~/stores/errorReportsStore";
import { usePendingProjectsStore } from "~/stores/pendingProjectsStore";
import { useLogout } from "~/composables/useLogout";
import { isAdmin } from "~/composables/useTeachers";
import { useUserStore } from "~/stores/userStore";

/** Everything that is not one of the week's five screens — `useAdminNav` holds the lists. */
definePageMeta({
  layout: "dashboard" as any,
  middleware: "admin-check" as any,
  title: "Mai multe",
});

/** Remembered while the app is open: coming back from a screen in here finds the list still open. */
const advancedOpen = useState("more-advanced-open", () => false);

const { handleLogout } = useLogout();
const userStore = useUserStore();
const moreLinks = computed(() =>
  MORE_LINKS.filter((link) => !link.adminOnly || isAdmin(userStore.user?.role))
);

const pendingProjects = usePendingProjectsStore();
const errorReports = useErrorReportsStore();
</script>
