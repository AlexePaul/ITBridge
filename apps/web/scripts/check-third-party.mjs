import { untilHydrated } from "./keyboard.mjs";
import {
  isMapRequest,
  launchChromium,
  publicPaths,
  startPreviewServer,
  stubGoogleMap,
} from "./preview-site.mjs";

/**
 * E07/S5's acceptance, run rather than remembered: **no public page talks to a third party or gets
 * a cookie set, except the two that show the Google map, and those only for the map.**
 *
 * The story asks for this "verified in the network tab, not in configuration": what leaves a page
 * is a fact about the browser, and nothing in the source says "call Google on scroll".
 *
 * So this loads every page the sitemap publishes in a real Chromium, scrolls each one to the
 * bottom to give anything lazy its cue, and fails on a request that leaves the origin.
 *
 * **Scrolling is the whole point of the run**, not a flourish. Without it something lazy below the
 * fold never fires, and the check reports a clean network on a page that would call a third party
 * the instant a reader moved.
 *
 * **The map is the one exception, and it is checked rather than skipped.** Since 31 December 2026
 * it loads by itself, with a line that offers "Accept" and "Doar esențiale" (`CookieNotice`). A page
 * with a map has to ask for it without a press, show it unclipped, and show the line; after "Doar
 * esențiale" neither the line nor a request to Google may come back. Google itself is answered from here, so the run makes no request
 * outside and does not go red when Google is slow.
 *
 * **Cookies are counted from zero**: the site's own number is none, map pages included, because the
 * answer is kept in `localStorage`.
 */

// 3126, not 3124: that one belongs to `check-a11y-auth.mjs`, and it is written into CI's
// `CORS_ORIGINS` and into CLAUDE.md twice, so this is the one that moves. The two checks are
// separate jobs in CI and never met there; locally they are two commands somebody runs together.
const PORT = Number(process.env.THIRD_PARTY_PORT ?? 3126);

/** The two addresses of the school, each with its own page. */
const MAP_PAGES = 2;

/**
 * How far a page is scrolled, and how long anything lazy is given to fire.
 *
 * A single jump to the bottom is not enough: `loading="lazy"` and `IntersectionObserver` both key
 * off elements coming into view, and a page that teleports past them can leave them unobserved.
 * Stepping down a viewport at a time is what a reader does.
 */
async function scrollThrough(page) {
  await page.evaluate(async () => {
    const step = window.innerHeight;
    for (let y = 0; y < document.body.scrollHeight; y += step) {
      window.scrollTo(0, y);
      await new Promise((resolve) => setTimeout(resolve, 120));
    }
    window.scrollTo(0, document.body.scrollHeight);
    await new Promise((resolve) => setTimeout(resolve, 400));
  });
  // Anything the last scroll started still has to be allowed to leave.
  await page.waitForTimeout(500);
}

async function auditPage(context, base, path) {
  const origin = new URL(base).origin;
  const page = await context.newPage();
  /** Foreign requests, one per origin so an embed is one line, not forty; the map is kept apart. */
  const foreign = new Map();

  page.on("request", (request) => {
    const url = request.url();
    // `data:` and `blob:` never leave the machine, and `about:blank` is not a fetch.
    if (!url.startsWith("http://") && !url.startsWith("https://")) return;
    const requestOrigin = new URL(url).origin;
    if (requestOrigin === origin) return;
    const key = isMapRequest(url) ? `${requestOrigin}/maps` : requestOrigin;
    if (!foreign.has(key)) foreign.set(key, url);
  });

  try {
    const response = await page.goto(`${base}${path}`, { waitUntil: "load" });
    if (!response || !response.ok()) {
      throw new Error(`${path} answered ${response ? response.status() : "nothing"}`);
    }
    await scrollThrough(page);
    const cookies = await context.cookies();
    return { foreign: [...foreign.entries()], cookies };
  } finally {
    await page.close();
  }
}

const isOpen = (clip) =>
  clip === "none" || (/^inset\(0px( 0px 0(\.0+)?%)?/.test(clip) && !/100%/.test(clip));

/**
 * What is wrong with a page that shows the map, as sentences; empty when nothing is.
 *
 * Presses "Doar esențiale" and opens the page again: from then on the map may not be asked for, not
 * even by the HTML the server sent before the answer was read.
 */
async function mapProblems(context, base, path) {
  const page = await context.newPage();
  const problems = [];
  let mapRequests = 0;
  page.on("request", (request) => {
    if (/^https?:/.test(request.url()) && isMapRequest(request.url())) mapRequests += 1;
  });
  try {
    await page.goto(`${base}${path}`, { waitUntil: "load" });
    await untilHydrated(page);
    await page.waitForTimeout(300);
    if (mapRequests > 0 || (await page.locator(".cookie-notice").isVisible())) {
      problems.push("the map or its cookie line is there before the reader comes near");
    }
    await scrollThrough(page);

    // The plate is animated open, so the clip is read until it gets there rather than once.
    const plate = page.locator(".map-plate .plate");
    let clip = "";
    for (let tries = 0; tries < 40; tries += 1) {
      clip = await plate.evaluate((el) => getComputedStyle(el).clipPath);
      if (isOpen(clip)) break;
      await page.waitForTimeout(100);
    }
    if (!isOpen(clip)) {
      problems.push(`the map is clipped: ${clip}`);
    }

    const notice = page.locator(".cookie-notice");
    if (!(await notice.isVisible())) return [...problems, "the cookie line is missing"];
    await notice.getByRole("button", { name: "Doar esențiale" }).click();

    mapRequests = 0;
    await page.reload({ waitUntil: "load" });
    await scrollThrough(page);
    if (await notice.isVisible()) problems.push("the cookie line came back after an answer");
    if (mapRequests > 0) problems.push('the map was asked for after "Doar esențiale"');
    if (!(await page.locator(".map-off").isVisible())) {
      problems.push('nothing stands in the map\'s place after "Doar esențiale"');
    }

    // The answer has to be as easy to take back as it was to give, in both directions.
    for (const [button, expected] of [
      ["Pornește harta", true],
      ["Oprește harta", false],
    ]) {
      await page.goto(`${base}/confidentialitate-si-cookies`, { waitUntil: "load" });
      await untilHydrated(page);
      await page.getByRole("button", { name: button }).click();
      mapRequests = 0;
      await page.goto(`${base}${path}`, { waitUntil: "load" });
      await scrollThrough(page);
      if (mapRequests > 0 !== expected) {
        problems.push(`the map ${expected ? "was not" : "was still"} asked for after "${button}"`);
      }
    }
    return problems;
  } finally {
    await page.close();
  }
}

async function main() {
  const { base, stop } = await startPreviewServer(PORT);
  let browser;
  let failures = 0;
  let maps = 0;

  try {
    const paths = await publicPaths(base);
    browser = await launchChromium();

    for (const path of paths) {
      // A fresh context per page, so a cookie one page sets cannot be blamed on the next, and so
      // every page is measured as the first page of a first visit — which is what a reader
      // arriving from a search result actually is.
      const context = await browser.newContext();
      try {
        await stubGoogleMap(context);
        const { foreign, cookies } = await auditPage(context, base, path);
        const strangers = foreign.filter(([, example]) => !isMapRequest(example));
        const hasMap = foreign.length > strangers.length;
        if (hasMap) maps += 1;
        const problems = hasMap ? await mapProblems(context, base, path) : [];

        if (strangers.length === 0 && cookies.length === 0 && problems.length === 0) {
          console.log(`  ok  ${path}${hasMap ? " (map)" : ""}`);
          continue;
        }
        failures += 1;
        console.error(`FAIL  ${path}`);
        for (const [requestOrigin, example] of strangers) {
          console.error(`        request to ${requestOrigin}`);
          console.error(`          e.g. ${example}`);
        }
        for (const cookie of cookies) {
          console.error(`        cookie ${cookie.name} (domain ${cookie.domain})`);
        }
        for (const problem of problems) console.error(`        ${problem}`);
      } finally {
        await context.close();
      }
    }
  } finally {
    await browser?.close();
    stop();
  }

  if (maps !== MAP_PAGES) {
    failures += 1;
    console.error(
      `\n${maps} page(s) loaded the map by themselves and ${MAP_PAGES} should: one per school location.`
    );
  }
  if (failures > 0) {
    console.error(
      `\n${failures} problem(s). A new third party needs its own line to the reader, and the cookie policy has to name it, before this check is changed.`
    );
    process.exitCode = 1;
    return;
  }
  console.log(
    "\nNo public page leaves the origin or sets a cookie, except for the Google map on the location pages, which says so."
  );
}

await main();
