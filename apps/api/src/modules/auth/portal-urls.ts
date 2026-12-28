/**
 * Where the site and the office's app live, from the backend's point of view.
 *
 * `SITE_URL` is the frontend's own variable — canonical tags, `og:url`, sitemap entries — and it is
 * reused here rather than adding a second one, because a second could disagree with the first and
 * the failure would be a link pointing at a domain the school no longer uses.
 *
 * The fallback matches `nuxt.config.ts`: the real domain. A link built with a localhost base and
 * sent to a parent is a dead link, so if the variable is missing the safer wrong answer is
 * production, not this machine.
 */
export const DEFAULT_SITE_URL = 'https://itbridgeschool.com';

export function siteBase(): string {
    return (process.env.SITE_URL?.trim() || DEFAULT_SITE_URL).replace(/\/+$/, '');
}

/** Where the office's app answers in production: its own host, since the public site has no `/admin`. */
export const DEFAULT_APP_URL = 'https://app.itbridgeschool.com';

/**
 * The base of every link to an admin screen.
 *
 * In production the public host answers 404 on `/admin/**` (`APP_HOST` in `apps/web`), so a link
 * built on `siteBase()` took the office to a missing page from its own notification mail. Anywhere
 * else one host serves both halves, so `SITE_URL` is right as it is.
 */
export function appBase(): string {
    const site = siteBase();
    return site === DEFAULT_SITE_URL ? DEFAULT_APP_URL : site;
}

/**
 * The public contact page — the link every message to a family ends in.
 */
export function contactUrl(): string {
    return `${siteBase()}/contact`;
}

/** One invoice, readable without an account by whoever holds the link. */
export function invoiceUrl(publicId: string): string {
    return `${siteBase()}/invoices/${encodeURIComponent(publicId)}`;
}

/** One family's page on the admin side — where the office records or withdraws a consent (E07 S2). */
export function adminFamilyUrl(profileId: number): string {
    return `${appBase()}/admin/profiles/${profileId}`;
}

/**
 * The „nu mai vreau" link at the foot of every marketing e-mail — E17 S4.
 *
 * A public page rather than a bare endpoint, because the link is a `GET` in an e-mail and mail
 * clients, scanners and link-preview bots fetch those without anybody clicking. A `GET` that
 * unsubscribed on sight would quietly opt families out of a newsletter they never refused, and the
 * evidence would look exactly like people refusing. The page asks first; the write is a `POST`.
 */
export function unsubscribeUrl(token: string): string {
    return `${siteBase()}/dezabonare?token=${encodeURIComponent(token)}`;
}
