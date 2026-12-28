import { useApi } from "./useApi";

/** The browser's subscription, as `PushSubscription.toJSON()` gives it. */
export interface PushSubscriptionBody {
  endpoint: string;
  keys: { p256dh: string; auth: string };
}

/** Phone notifications for the office. ADMIN. */
export const usePushApi = () => {
  const api = useApi();

  const fetchKey = async () => (await api<{ publicKey: string }>("/push/key")).publicKey;

  const subscribe = async (body: PushSubscriptionBody) =>
    api<void>("/push/subscribe", { method: "POST", body });

  const unsubscribe = async (endpoint: string) =>
    api<void>("/push/unsubscribe", { method: "POST", body: { endpoint } });

  return { fetchKey, subscribe, unsubscribe };
};
