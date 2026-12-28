import { authInitialized } from "~/plugins/01.auth.client";
import { useUserStore } from "~/stores/userStore";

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

  if (userStore.user.role !== "ADMIN") {
    return navigateTo("/");
  }
});
