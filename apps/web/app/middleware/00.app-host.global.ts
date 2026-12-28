import { APP_HOME, APP_SIGN_IN, hostVerdict } from "#shared/app-host";

/**
 * The browser's half of "the app lives on its own host" — see `shared/app-host.ts`. The server
 * answers a typed address; this answers a navigation that never leaves the page: signing out of the
 * app goes to `/`, which on the app's host is not a page.
 *
 * Runs first (`00`), before the auth gate, so a hidden address is a 404 and not a redirect to a
 * sign-in form that is itself hidden on that host.
 */
export default defineNuxtRouteMiddleware((to) => {
  const appHost = useRuntimeConfig().public.appHost as string | undefined;
  if (!appHost) return;

  const verdict = hostVerdict(useRequestURL().host, appHost, to.path);
  if (verdict === "hidden") {
    return abortNavigation(createError({ statusCode: 404, statusMessage: "Page Not Found" }));
  }
  if (verdict === "to-app") return navigateTo(APP_HOME);

  // On the app's host the sign-in form stands alone: the site's navigation around it would be a
  // bar of links that all lead back here.
  if (to.path === APP_SIGN_IN) to.meta.layout = false;
});
