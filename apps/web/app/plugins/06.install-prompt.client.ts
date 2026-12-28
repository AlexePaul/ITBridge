import { listenForInstallPrompt } from "~/composables/useInstallPrompt";

/**
 * Catches the browser's "this page can be installed" event before any component is mounted to
 * hear it. Touches no network and cannot throw; see `useInstallPrompt`.
 */
export default defineNuxtPlugin(() => {
  listenForInstallPrompt(window);
});
