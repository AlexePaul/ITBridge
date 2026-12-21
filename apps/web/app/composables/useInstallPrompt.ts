/**
 * Installing the admin area as a phone app.
 *
 * Android and desktop Chrome announce that the page can be installed with `beforeinstallprompt`,
 * once, shortly after load — so the listener is attached by a plugin
 * (`plugins/06.install-prompt.client.ts`), not by the component that draws the button, which may
 * mount after the event has gone. The state is module-level for the same reason: the plugin fills
 * it, the button reads it.
 *
 * iOS has no such event and no way to install from a button: the only route is Share → "Add to
 * Home Screen", so there the button explains the two taps instead.
 */

/** The part of `BeforeInstallPromptEvent` this uses; the type is not in TypeScript's DOM library. */
export interface InstallPromptEvent extends Event {
  prompt: () => Promise<void>;
  userChoice: Promise<{ outcome: "accepted" | "dismissed" }>;
}

export type InstallWay = "prompt" | "ios" | "none";

const pending = shallowRef<InstallPromptEvent | null>(null);
const installed = ref(false);

/** Called once, from the plugin. */
export const listenForInstallPrompt = (target: Window): void => {
  target.addEventListener("beforeinstallprompt", (event) => {
    // Chrome would otherwise show its own banner, at a moment of its choosing.
    event.preventDefault();
    pending.value = event as InstallPromptEvent;
  });
  target.addEventListener("appinstalled", () => {
    pending.value = null;
    installed.value = true;
  });
};

/** iPadOS reports itself as a Mac; the touch points give it away. */
export const isIos = (userAgent: string, maxTouchPoints: number): boolean =>
  /iPhone|iPad|iPod/.test(userAgent) || (/Macintosh/.test(userAgent) && maxTouchPoints > 1);

export const installWayFor = (state: {
  standalone: boolean;
  installed: boolean;
  hasPrompt: boolean;
  ios: boolean;
}): InstallWay => {
  if (state.standalone || state.installed) return "none";
  if (state.hasPrompt) return "prompt";
  return state.ios ? "ios" : "none";
};

export const useInstallPrompt = () => {
  const standalone = ref(false);
  const ios = ref(false);

  onMounted(() => {
    standalone.value =
      window.matchMedia("(display-mode: standalone)").matches ||
      (navigator as Navigator & { standalone?: boolean }).standalone === true;
    ios.value = isIos(navigator.userAgent, navigator.maxTouchPoints);
  });

  const way = computed(() =>
    installWayFor({
      standalone: standalone.value,
      installed: installed.value,
      hasPrompt: pending.value !== null,
      ios: ios.value,
    })
  );

  /** Shows the browser's install dialog. The event can be used once, so it is dropped after. */
  const install = async (): Promise<void> => {
    const event = pending.value;
    if (!event) return;
    pending.value = null;
    await event.prompt();
    const { outcome } = await event.userChoice;
    if (outcome === "accepted") installed.value = true;
  };

  return { way, install };
};
