import { APP_VIEWPORT } from "#shared/app-viewport";

/** Called by the app's own pages — the dashboard layout and the sign-in. See `shared/app-viewport.ts`. */
export const useAppViewport = () =>
  useHead({
    htmlAttrs: { class: "app-screen" },
    meta: [{ name: "viewport", content: APP_VIEWPORT }],
  });
