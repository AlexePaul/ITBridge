import { authInitialized } from "~/plugins/01.auth.client";
import { useUserStore } from "~/stores/userStore";
import { isAdmin, isStaff } from "~/composables/useTeachers";

export default defineNuxtRouteMiddleware(async (to) => {
  // Server-side: skip, plugin is client-only; client nav will enforce
  if (import.meta.server) return;

  // Block until auth initialization completes
  if (!authInitialized.value) {
    await new Promise<void>((resolve) => {
      const stop = watch(authInitialized, (v) => {
        if (v) {
          stop();
          resolve();
        }
      });
    });
  }

  const userStore = useUserStore();

  if (!userStore.user) {
    // A notification opened with no session, or while the server did not answer, still lands on the
    // class it was about once signed in.
    return navigateTo({ path: "/auth/login", query: { inapoi: to.fullPath } });
  }

  if (!isStaff(userStore.user.role)) {
    return navigateTo("/");
  }

  // The accounts are the admin's; everything else is a teacher's too.
  if (to.meta.adminOnly && !isAdmin(userStore.user.role)) {
    return navigateTo("/admin/dashboard");
  }
});
