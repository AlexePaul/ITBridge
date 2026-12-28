import { createVersionWatch } from "~/composables/useNewVersion";

/**
 * Moves an app left open onto the new version, at the next tap on a link.
 *
 * At a navigation and never in place: the screen being left has nothing more to lose, while a
 * reload under somebody's hands would take a half-typed form with it. Only the admin area, which is
 * what gets installed and left open.
 */
export default defineNuxtPlugin(() => {
  const { app } = useRuntimeConfig();
  const latest = `${app.baseURL}${app.buildAssetsDir}/builds/latest.json`.replace(/\/{2,}/g, "/");
  const watch = createVersionWatch(app.buildId, async () => {
    const response = await fetch(`${latest}?${Date.now()}`, { cache: "no-store" });
    return response.ok ? ((await response.json()) as { id?: string }).id : undefined;
  });

  document.addEventListener("visibilitychange", () => {
    if (document.visibilityState === "visible") void watch.check();
  });

  useRouter().beforeEach((to, from) => {
    if (!watch.isOutdated() || to.path === from.path || !to.path.startsWith("/admin")) return;
    window.location.assign(to.fullPath);
    // Never settled, not `false`: a refused Back is undone by the router with a `history.go` of its
    // own, which cancels the load just started and leaves the button dead.
    return new Promise<never>(() => {});
  });
});
