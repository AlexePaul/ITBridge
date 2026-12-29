import { usePushApi, type PushSubscriptionBody } from "~/composables/api/usePushApi";
import { isIos } from "~/composables/useInstallPrompt";
import { useUserStore } from "~/stores/userStore";

/**
 * Phone notifications for the office: a register not taken, the month's invoices.
 *
 * `off`: the button turns them on. `install`: an iPhone gives notifications only to an installed
 * app, so the button would do nothing there. `denied`: the browser was told no, and only its own
 * settings can undo that. `unsupported`: nothing to offer.
 */
export type PushState = "checking" | "off" | "on" | "install" | "denied" | "unsupported";

export const pushStateFor = (browser: {
  supported: boolean;
  ios: boolean;
  standalone: boolean;
  permission: NotificationPermission;
  subscribed: boolean;
}): PushState => {
  if (browser.ios && !browser.standalone) return "install";
  if (!browser.supported) return "unsupported";
  if (browser.permission === "denied") return "denied";
  return browser.permission === "granted" && browser.subscribed ? "on" : "off";
};

/** The server's key is base64url text; the browser wants its bytes. */
export const keyBytes = (key: string): Uint8Array<ArrayBuffer> => {
  const base64 = key.replace(/-/g, "+").replace(/_/g, "/");
  const text = atob(base64.padEnd(Math.ceil(base64.length / 4) * 4, "="));
  const bytes = new Uint8Array(text.length);
  for (let index = 0; index < text.length; index += 1) bytes[index] = text.charCodeAt(index);
  return bytes;
};

/** Only what the server stores: browsers also send `expirationTime`, which the API refuses. */
export const bodyOf = (subscription: Pick<PushSubscription, "toJSON">): PushSubscriptionBody => {
  const { endpoint, keys } = subscription.toJSON();
  return {
    endpoint: endpoint ?? "",
    keys: { p256dh: keys?.p256dh ?? "", auth: keys?.auth ?? "" },
  };
};

const sameKey = (held: ArrayBuffer | null | undefined, key: Uint8Array): boolean => {
  if (!held) return false;
  const bytes = new Uint8Array(held);
  return bytes.length === key.length && bytes.every((byte, index) => byte === key[index]);
};

/** Shared, so turning them on from „Azi" is seen by „Mai multe". */
const state = ref<PushState>("checking");
/** Whose phone the server was told this is. A reminder goes to one person, so it has to be who is signed in now. */
let confirmedFor: number | null = null;

export const useOfficePush = () => {
  const pushApi = usePushApi();
  const userStore = useUserStore();
  const busy = ref(false);

  const registration = () => navigator.serviceWorker.getRegistration("/admin/");

  const supported = () =>
    "serviceWorker" in navigator && "PushManager" in window && "Notification" in window;

  const refresh = async (): Promise<void> => {
    const subscription = supported()
      ? await (await registration())?.pushManager.getSubscription()
      : null;
    state.value = pushStateFor({
      supported: supported(),
      ios: isIos(navigator.userAgent, navigator.maxTouchPoints),
      standalone:
        window.matchMedia("(display-mode: standalone)").matches ||
        (navigator as Navigator & { standalone?: boolean }).standalone === true,
      permission: "Notification" in window ? Notification.permission : "default",
      subscribed: Boolean(subscription),
    });
    if (state.value === "on" && subscription && confirmedFor !== userStore.user?.id)
      await confirm(subscription);
  };

  /**
   * Once per opening and per person, says again to the server what the browser holds. The browser keeps a
   * subscription the server may have lost, or made for a key the server no longer has, and the
   * screen said „pornite" over a phone that would never ring.
   */
  const confirm = async (subscription: PushSubscription): Promise<void> => {
    try {
      const key = keyBytes(await pushApi.fetchKey());
      if (!sameKey(subscription.options.applicationServerKey, key)) {
        state.value = "off";
        return;
      }
      await pushApi.subscribe(bodyOf(subscription));
      confirmedFor = userStore.user?.id ?? null;
    } catch (err: unknown) {
      // No network, or the server is down: asked again the next time the screen is opened. An
      // answer that refuses it is different: this phone will not ring, so the screen says „oprite".
      const status = (err as { statusCode?: number }).statusCode ?? 0;
      if (status >= 400 && status < 500 && status !== 401 && status !== 429) state.value = "off";
    }
  };

  /** Asks the browser, then the server. Throws what either refuses, for the caller to say. */
  const enable = async (): Promise<void> => {
    if (busy.value) return;
    busy.value = true;
    try {
      // First, and before any request: Safari shows the question only straight from the tap.
      const permission = await Notification.requestPermission();
      if (permission !== "granted") return;

      const key = keyBytes(await pushApi.fetchKey());
      const worker =
        (await registration()) ??
        (await navigator.serviceWorker.register("/sw.js", { scope: "/admin/" }));
      const held = await worker.pushManager.getSubscription();
      // A subscription made for another key is refused by the push service at every send.
      if (held && !sameKey(held.options.applicationServerKey, key)) await held.unsubscribe();
      // A worker registered a moment ago has to be active before it can subscribe.
      const active = worker.active ? worker : await activated(worker);
      const subscription =
        (await active.pushManager.getSubscription()) ??
        (await active.pushManager.subscribe({ userVisibleOnly: true, applicationServerKey: key }));
      try {
        await pushApi.subscribe(bodyOf(subscription));
      } catch (err: unknown) {
        // A subscription only the browser knows about would read as „pornite" and never ring.
        await subscription.unsubscribe();
        throw err;
      }
      confirmedFor = userStore.user?.id ?? null;
    } finally {
      busy.value = false;
      await refresh();
    }
  };

  const disable = async (): Promise<void> => {
    if (busy.value) return;
    busy.value = true;
    try {
      const subscription = await (await registration())?.pushManager.getSubscription();
      if (subscription) {
        await pushApi.unsubscribe(subscription.endpoint);
        await subscription.unsubscribe();
      }
      confirmedFor = null;
    } finally {
      busy.value = false;
      await refresh();
    }
  };

  /**
   * Signing out: this phone is nobody's until somebody signs in, and `refresh` then gives it to
   * them. The browser keeps its subscription, so nothing is asked twice.
   */
  const release = async (): Promise<void> => {
    try {
      const subscription = supported()
        ? await (await registration())?.pushManager.getSubscription()
        : null;
      if (subscription) await pushApi.unsubscribe(subscription.endpoint);
    } catch {
      // Signing out must not wait on this; whoever signs in next takes the phone over anyway.
    }
    confirmedFor = null;
  };

  return { state: readonly(state), busy: readonly(busy), refresh, enable, disable, release };
};

const activated = (worker: ServiceWorkerRegistration): Promise<ServiceWorkerRegistration> =>
  new Promise((resolve) => {
    const pending = worker.installing ?? worker.waiting;
    if (!pending) return resolve(worker);
    pending.addEventListener("statechange", () => {
      if (pending.state === "activated") resolve(worker);
    });
  });
