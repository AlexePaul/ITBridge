/**
 * The app lives on its own host.
 *
 * With `APP_HOST` set (`app.itbridgeschool.com`), the admin area and its sign-in answer only there,
 * and that host answers nothing else. On every other host — the public site — the same addresses
 * are a 404, as if they did not exist: nothing on the site links to them, so the only way in is to
 * type the app's address. Unset, nothing changes and one host serves both, which is what local
 * development and the checks in CI run on.
 *
 * This hides the door; it does not lock it. What keeps a stranger out is the password, and the
 * address block the API puts on repeated wrong ones (`LoginBlockService`).
 *
 * The rule is pure and read from three places that must agree: the Nitro middleware (a real 404 or
 * redirect for whatever reaches the server), the route middleware (navigation inside the browser)
 * and the Vercel routes in `nuxt.config.ts` (the prerendered pages, which never reach Nitro).
 */

export const APP_HOME = "/admin/dashboard";
export const APP_SIGN_IN = "/auth/login";

/** What the app host serves as pages. */
export const isAppPath = (path: string): boolean => {
  const clean = path.replace(/\/+$/, "") || "/";
  return clean === "/admin" || clean.startsWith("/admin/") || clean === APP_SIGN_IN;
};

/** Files and server routes either host needs to draw a page: build output, icons, the manifest. */
export const isAssetPath = (path: string): boolean =>
  /^\/(_nuxt|_fonts|_ipx|__nuxt|api)\//.test(path) || /\.[a-z0-9]+$/i.test(path);

export type HostVerdict = "serve" | "hidden" | "to-app";

export const sameHost = (host: string, appHost: string): boolean =>
  host.trim().toLowerCase() === appHost.trim().toLowerCase();

export const hostVerdict = (
  host: string,
  appHost: string | undefined,
  path: string
): HostVerdict => {
  if (!appHost) return "serve";
  if (sameHost(host, appHost)) return isAppPath(path) || isAssetPath(path) ? "serve" : "to-app";
  return isAppPath(path) ? "hidden" : "serve";
};

/**
 * The Vercel route that sends every page of the app host that is not the app to the dashboard.
 * Needed there, and only there: a prerendered page is a static file Vercel serves before Nitro is
 * asked, so the server middleware never sees it. Kept beside `isAppPath` and `isAssetPath` because
 * it is the same rule written as one pattern — `app-host.spec.ts` holds the two together.
 */
export const APP_HOST_PAGE_PATTERN =
  "^/(?!admin(?:/|$)|auth/login/?$|_nuxt/|_fonts/|_ipx/|__nuxt/|api/)[^.]*$";

export const vercelAppHostRoutes = (appHost: string | undefined) =>
  appHost
    ? [
        {
          src: APP_HOST_PAGE_PATTERN,
          has: [{ type: "host" as const, value: appHost }],
          status: 307,
          headers: { Location: APP_HOME },
        },
      ]
    : [];
