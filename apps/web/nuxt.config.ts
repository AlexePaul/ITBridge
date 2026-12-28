import { readdirSync, readFileSync } from "node:fs";
import { fileURLToPath } from "node:url";
import { legacyRouteRules } from "./shared/legacy-redirects";
import { PUBLIC_PAGES } from "./shared/seo";
import { vercelAppHostRoutes } from "./shared/app-host";
import { isParked } from "./shared/parked-pages";

const LEGAL_ARCHIVE_DIR = fileURLToPath(new URL("../../docs/legal/versiuni", import.meta.url));

/**
 * `#legal-archive`: every kept version of a legal text, `<document>/<version>` → its Markdown,
 * read from `docs/legal/versiuni/` when the server is built. The documents in force are bundled as
 * imports (`server/legal-sources.ts`); the archive grows file by file, so it is written from the
 * folder instead of from a list somebody has to keep in step with it.
 */
const legalArchiveModule = (): string => {
  const texts: Record<string, string> = {};
  for (const folder of readdirSync(LEGAL_ARCHIVE_DIR, { withFileTypes: true })) {
    if (!folder.isDirectory()) continue;
    for (const file of readdirSync(`${LEGAL_ARCHIVE_DIR}/${folder.name}`)) {
      if (!file.endsWith(".md")) continue;
      texts[`${folder.name}/${file.slice(0, -".md".length)}`] = readFileSync(
        `${LEGAL_ARCHIVE_DIR}/${folder.name}/${file}`,
        "utf8"
      );
    }
  }
  return `export default ${JSON.stringify(texts)};`;
};

// https://nuxt.com/docs/api/configuration/nuxt-config
export default defineNuxtConfig({
  compatibilityDate: "2025-07-15",
  devtools: {
    enabled: true,

    timeline: {
      enabled: true,
    },
  },
  // `nuxt-auth-utils` was registered but never used — authentication runs
  // through the NestJS backend, not a Nitro session — and without
  // NUXT_SESSION_PASSWORD it logged an error on every SSR render.
  modules: ["@nuxt/ui", "@nuxt/image", "@pinia/nuxt"],
  css: ["~/assets/css/main.css"],

  // Every icon the sources name goes into the JavaScript the browser already has. Without this,
  // `@iconify-json/lucide` only keeps them off Iconify's servers: each one is still fetched from our
  // own `/api/_nuxt_icon` the first time it is drawn — and the teacher's phone draws the cloud icon,
  // "saved here, waiting for the network", only when the network is gone, so it never appeared
  // (QA of 27 September 2026). The scan reads literal `i-lucide-…` names; a name built at runtime
  // is not found, so write icon names out whole. `.ts` is added to its default globs because the
  // toasts and the error plugin name their icons there.
  icon: {
    clientBundle: {
      scan: { globInclude: ["**/*.{vue,ts}"] },
      sizeLimitKb: 256,
    },
  },

  // `@itbridge/types` is a linked workspace package, and Vite leaves those out of its dependency
  // pre-bundling — it serves them to the browser as source. The package is compiled to CommonJS,
  // for `apps/api`, so the browser got `exports.Weekday = ...` and refused it with "does not
  // provide an export named 'Weekday'". Every admin page imports a runtime value from the
  // contract (`WEEKDAY_LABELS`), so the whole portal answered 500 under `pnpm dev` while the
  // public pages — which import types only, erased at compile time — were fine.
  //
  // Listing it here makes Vite pre-bundle it into ESM like any other CommonJS dependency. It is
  // dev-only: `nuxt build` bundles the package through Rollup, which handles CJS on its own.
  vite: {
    optimizeDeps: {
      include: ["@itbridge/types"],
    },
  },
  // The classical system is a light one; the dark palette follows the reader's
  // own system setting rather than a switch in the header.
  colorMode: {
    preference: "system",
    fallback: "light",
  },
  app: {
    // Pages cross over instead of cutting: the outgoing one settles, the
    // incoming one lifts in. `out-in` matters beyond taste — the reveal
    // observer measures the incoming page against the viewport, and an
    // overlapping outgoing page would still be scrolling through it.
    pageTransition: { name: "page", mode: "out-in" },
    head: {
      htmlAttrs: { lang: "ro" },
      link: [
        { rel: "icon", type: "image/x-icon", href: "/favicon.ico" },
        { rel: "icon", type: "image/png", sizes: "32x32", href: "/favicon-32x32.png" },
        { rel: "icon", type: "image/png", sizes: "16x16", href: "/favicon-16x16.png" },
        { rel: "apple-touch-icon", sizes: "180x180", href: "/apple-touch-icon.png" },
        { key: "manifest", rel: "manifest", href: "/site.webmanifest" },
      ],
      // The palette follows the reader's system setting, so the browser chrome
      // has to as well — a single value paints a pale bar over a dark page.
      // `site.webmanifest` cannot express a media query; its light value still
      // applies to the PWA splash, which is correct.
      meta: [
        { name: "theme-color", content: "#f3f2f2", media: "(prefers-color-scheme: light)" },
        { name: "theme-color", content: "#201f1d", media: "(prefers-color-scheme: dark)" },
      ],
    },
  },

  // Images are served in AVIF/WebP at the size the layout actually asks for, instead of one
  // full-resolution JPEG per slot. The ten photographs came to ~1.1MB brut; the same pictures at
  // equivalent quality are roughly 40% of that, which is E18/S2 and — since it is almost entirely
  // what decides LCP on a phone — E19/S5 as well.
  //
  // No `provider` is set on purpose. Locally that means IPX, which resizes in the Nitro server; on
  // Vercel the module detects the preset and hands the work to Vercel's own optimiser. Pinning one
  // would break the other.
  //
  // `screens` matches the breakpoints `classical.css` is drawn on, so a generated `srcset` offers
  // widths the layout can actually use rather than a generic ladder.
  //
  // The format is chosen per component, not here: `<NuxtPicture format="webp">` emits a `<source>`
  // and keeps the original JPEG as the `<img>` fallback. `<NuxtImg>` renders a single `<img>`, so it
  // could only ever serve one format — either no modern format at all, or no fallback for the
  // browsers that lack it.
  //
  // **WebP only, and AVIF deliberately not**, which is the opposite of what one would assume.
  // Measured on these nine photographs at 620px, the width the layout actually asks for:
  //
  //     original 1056KB · resized JPEG 373KB · AVIF 347KB · WebP 239KB
  //
  // AVIF is barely better than a resized JPEG here, and on one picture it is larger. sharp's AVIF
  // encoder at its default effort is not good at this quality; WebP at 72 is. Since a browser takes
  // the *first* matching `<source>`, listing AVIF first would have served every modern browser the
  // worse of the two. If this is revisited, measure before adding it back.
  image: {
    quality: 72,
    screens: { xs: 380, sm: 520, md: 760, lg: 1024, xl: 1280 },
  },

  // Cormorant Garamond and Lora are self-hosted by @nuxt/fonts (pulled in by
  // @nuxt/ui). Every face carries a `unicode-range`, and @nuxt/fonts skips
  // preload for those by default, so the woff2 was only discovered after the
  // render-blocking stylesheet parsed and the headings swapped a round trip
  // late. `latin-ext` is not optional here: ș and ț live in it.
  fonts: {
    defaults: {
      preload: true,
      subsets: ["latin", "latin-ext"],
      styles: ["normal"],
      weights: [400, 600],
    },
  },
  // The superseded versions of the legal texts, served by `/api/legal/:doc/:version` (terms
  // §4.7), bundled into the function like the documents in force. Empty until the first published
  // text is replaced; `legal-versions.spec.ts` keeps it complete after that.
  nitro: {
    virtual: { "#legal-archive": legalArchiveModule },
    // On Vercel a prerendered page is served before Nitro is asked, so the rule that keeps the
    // public pages off the app's host has to be a route there — see `shared/app-host.ts`.
    vercel: { config: { routes: vercelAppHostRoutes(process.env.APP_HOST) } },
    prerender: {
      // Only the declared pages, never what they link to. Left on, the crawler
      // would follow the header into /auth/login and the footer into the
      // portal — pages that are noindex and, without the API, error out.
      crawlLinks: false,
    },
  },
  runtimeConfig: {
    // Server-only. Anything outside `public` stays on the server and is never
    // inlined into the client bundle — which is the whole reason the contact
    // form posts to `/api/contact` instead of calling Resend from the browser.
    resendApiKey: process.env.RESEND_API_KEY,
    // The From address. Its domain has to be verified in Resend, otherwise
    // every send comes back 403.
    contactFrom: process.env.CONTACT_FROM || "IT Bridge School <contact@itbridgeschool.com>",
    public: {
      apiBase: process.env.API_BASE,
      // The host the admin app answers on, and the only one (`shared/app-host.ts`). Unset, the
      // app is served beside the site, as it is locally.
      appHost: process.env.APP_HOST || "",
      // Canonical URLs, the sitemap and the structured data are all absolute:
      // they need the address the site is actually served from.
      siteUrl: process.env.SITE_URL || "https://itbridgeschool.com",
    },
  },

  // The Romanian slugs are the ones we want indexed; the English ones were
  // never linked from anywhere public, but a permanent redirect costs nothing
  // and keeps any stray link alive.
  // A parked page is not built at all (`shared/parked-pages.ts`): removed here, its address is the
  // 404 of a page that never existed, on every preset and every host.
  hooks: {
    "pages:extend"(pages) {
      for (let index = pages.length - 1; index >= 0; index--) {
        if (isParked(pages[index]!.path)) pages.splice(index, 1);
      }
    },
  },
  routeRules: {
    // Nothing here embeds the site, and the map iframes are embedded *by* it,
    // so denying framing outright costs nothing and closes clickjacking on the
    // login form once the backend goes live.
    "/**": {
      headers: {
        "x-content-type-options": "nosniff",
        "referrer-policy": "strict-origin-when-cross-origin",
        "content-security-policy": "frame-ancestors 'none'",
        // HTTPS on every later visit, decided here rather than left to the host.
        // Vercel is said to send it by default, but nobody had looked
        // (docs/lansare.md, item 4), and the header travels the same way as the
        // three above. Two years, Vercel's own value, so the two cannot disagree
        // if both arrive; no includeSubDomains, since the school's DNS is not
        // this file's to promise about, and no preload, which is a one-way door.
        // Browsers ignore it over plain HTTP, so the CI previews served on
        // http://127.0.0.1 are untouched.
        "strict-transport-security": "max-age=63072000",
        // The one locale signal at the HTTP level. The markup says the same
        // thing five times (html lang, og:locale, inLanguage…); this is the
        // sixth, for anything that reads headers before it reads HTML.
        "content-language": "ro-RO",
      },
    },
    /*
     * **Behind the login, nothing is rendered on the server.**
     *
     * Not a performance choice — a correctness one. Authentication is client-only by design
     * (`plugins/01.auth.client.ts`), so when Nitro renders `/admin/...` it has no user: the admin
     * shell comes out with the parent's menu, the portal comes out without the family's name, and
     * the browser then hydrates the real thing over the top. Vue patches the text and **leaves the
     * attributes alone** — its own warning says so — which is how the sidebar ended up with an
     * entry labelled "Rapoarte" whose `href` was `/`: a left click worked, because the router uses
     * the component's props, while ctrl-click, "open in new tab" and "copy link address" all went
     * to the public home page.
     *
     * The alternative was a `<ClientOnly>` around each user-dependent fragment, which fixes the two
     * we found and leaves the next one to be found the same way. These screens are `noindex`, carry
     * no SEO and fetch everything on mount, so server-rendering them buys nothing to trade against.
     */
    // The admin app's service worker (`public/sw.js`) is re-read on every visit, so a change to it
    // is never held back by a cached copy.
    "/sw.js": { headers: { "cache-control": "no-cache" } },
    "/admin/**": { ssr: false },
    "/user/**": { ssr: false },
    // The link in the email about a child's work. Same layout, same portal chrome, same reason —
    // and on the server it rendered a signed-in shell for a visitor nobody had signed in.
    "/files/**": { ssr: false },
    // A family's invoice, opened from WhatsApp: rendered per request, kept by nobody.
    "/invoices/**": {
      headers: { "cache-control": "private, no-store", "x-robots-tag": "noindex, nofollow" },
    },
    // The public pages are rendered once, at build, and served as files from
    // the CDN edge instead of through a serverless function on every request.
    // Nothing on them varies per request — the header's login state is filled
    // in client-side, the contact form posts to a route that stays dynamic —
    // so the HTML is byte-for-byte what SSR produced; what changes is that a
    // crawler gets it in tens of milliseconds instead of waiting on a cold
    // start. Google rations crawling by how fast a host answers, and a new
    // domain is rationed hard: Search Console shows five of these pages as
    // "discovered, currently not indexed", never fetched. This is the lever
    // on that which the repo owns. Derived from PUBLIC_PAGES, so an eighth page
    // is prerendered by being declared, not by being remembered here.
    //
    // All but `/proba`, the one public page that talks to the API: it reads
    // today's date for the birth-date field, and a date baked in at build
    // time would be a day behind by the next morning. It stays rendered per
    // request, as it always was. The legal pages are in PUBLIC_PAGES, so the
    // rule covers them too.
    ...Object.fromEntries(
      PUBLIC_PAGES.filter((page) => page.path !== "/proba").map((page) => [
        page.path,
        { prerender: true },
      ])
    ),
    "/courses": { redirect: { to: "/cursuri", statusCode: 301 } },
    "/about": { redirect: { to: "/despre-noi", statusCode: 301 } },
    // The other set of stray links: paths from the WordPress site that used to
    // serve itbridgeschool.ro, which now redirects here and keeps the path.
    ...legacyRouteRules(),
  },
});
