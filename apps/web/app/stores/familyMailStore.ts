import { defineStore } from "pinia";
import type { SystemStatus } from "~/types/system.types";

/**
 * Whether the platform writes to families at all — `MAIL_OUTBOX_ENABLED` on the server.
 *
 * Since 31 December 2026 only the office's own emails leave (Paul), while the screens went on saying
 * "familia primește un email": the office moved a child, read that, and nobody told the parent. Every
 * such sentence asks here, so it follows the server's setting and turns back by itself.
 *
 * Until the server has answered it is `false`: a family told twice loses nothing, one never told
 * finds a closed door. Loaded from the dashboard layout, again whenever the app comes back to the front; in memory, like its neighbours.
 */
export const useFamilyMailStore = defineStore("familyMail", () => {
  const known = ref(false);
  const emailed = ref(false);

  /**
   * The server said so. For a sentence that states a fact ("sunt oprite", "n-a plecat"), where the
   * safe guess above would be a false one.
   */
  const off = computed(() => known.value && !emailed.value);

  /** Without a provider key nothing leaves either, whoever it was meant for. */
  const setFrom = (mail: SystemStatus["mail"]) => {
    known.value = true;
    emailed.value = mail.families && mail.providerConfigured;
  };

  return { emailed, off, setFrom };
});
