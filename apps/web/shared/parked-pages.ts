/**
 * Pages that are written and not open yet.
 *
 * The platform launches as an office tool: the school's own people sign in, nobody else has an
 * account. Everything a family would reach on the public site is therefore parked until the school
 * decides to open it — the trial booking form, the pages of a parent's account, and the legal
 * texts, which are still drafts no lawyer has read. A parked page is not built: its route is
 * removed in `nuxt.config.ts`, so the address is the same 404 as one that never existed, it is in
 * neither the sitemap nor `llms.txt`, and nothing on the site links to it.
 *
 * Opening one is deleting its line here, then putting its links back where the site should lead to
 * it (`pnpm test:links` fails on a link to a parked page, never on a missing one). `/proba` and
 * `/auth/register` also have a line in the API's own list, `PARKED_ROUTES` in
 * `apps/api/src/common/parked-routes.ts`: left there, the page opens and its form answers 404.
 *
 * `/user/**` and `/files/**` are not listed: they sit behind a sign-in that, with `APP_HOST` set,
 * the public site does not serve.
 */
export const PARKED_PAGES = [
  // E20: books a trial through the API, as a family nobody at the school has spoken to.
  "/proba",
  // E17 S4: the way out of marketing mail, which is not being sent.
  "/dezabonare",
  // Drafts, with `[[…]]` still in them (`docs/legal/`).
  "/termeni",
  "/confidentialitate",
  "/cookies",
  "/acord-lucrari",
  "/versiuni",
  // A parent's account: making one, confirming it, claiming a family, resetting its password.
  "/auth/register",
  "/auth/confirm-email",
  "/auth/cont-familie",
  "/auth/forgot-password",
  "/auth/reset-password",
] as const;

/** Server routes that only parked pages read; they answer 404 with them. */
export const PARKED_SERVER_ROUTES = ["/api/legal"] as const;

const under = (roots: readonly string[], path: string): boolean => {
  const clean = (path.split(/[?#]/)[0] ?? "").replace(/\/+$/, "") || "/";
  return roots.some((root) => clean === root || clean.startsWith(`${root}/`));
};

export const isParked = (path: string): boolean => under(PARKED_PAGES, path);

export const isParkedServerRoute = (path: string): boolean => under(PARKED_SERVER_ROUTES, path);
