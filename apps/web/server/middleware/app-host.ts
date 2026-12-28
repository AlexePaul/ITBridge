import { APP_HOME, hostVerdict, sameHost } from "#shared/app-host";
import { isParkedServerRoute } from "#shared/parked-pages";

/**
 * The server's half of "the app lives on its own host" — see `shared/app-host.ts`.
 *
 * On the public site the admin area and its sign-in are a 404; on the app's host everything that
 * is not the app goes to the dashboard. The app's host also asks not to be indexed: its only page
 * a crawler could read is a sign-in form.
 */
export default defineEventHandler((event) => {
  // What only a parked page reads is closed with it — see `shared/parked-pages.ts`.
  if (isParkedServerRoute(event.path)) {
    throw createError({ statusCode: 404, statusMessage: "Page Not Found" });
  }

  const appHost = useRuntimeConfig(event).public.appHost as string | undefined;
  if (!appHost) return;

  const host = getRequestHost(event, { xForwardedHost: true });
  if (sameHost(host, appHost)) setResponseHeader(event, "x-robots-tag", "noindex, nofollow");

  const verdict = hostVerdict(host, appHost, event.path.split("?")[0] ?? "/");
  if (verdict === "hidden") {
    throw createError({ statusCode: 404, statusMessage: "Page Not Found" });
  }
  if (verdict === "to-app") return sendRedirect(event, APP_HOME, 307);
});
