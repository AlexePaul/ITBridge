import { createRequire } from "node:module";
import { dirname, resolve } from "node:path";
import { fileURLToPath } from "node:url";
import { chromium, devices, webkit } from "playwright";
import { launchChromium } from "../preview-site.mjs";
import { ADMIN } from "./stack.mjs";

const API = resolve(dirname(fileURLToPath(import.meta.url)), "../../../api/package.json");
const sharp = createRequire(API)("sharp");

/**
 * The two ways the office opens the app. The phone is WebKit, the engine every browser on an iPhone
 * has to use, on an iPhone's screen and touch; it is still not an iPhone — no home-screen install,
 * no notifications, no WhatsApp, and Apple's own PDF viewer is not in it.
 */
export const DEVICES = {
  iphone: { label: "Telefon", options: devices["iPhone 15"] },
  desktop: { label: "Calculator", options: { viewport: { width: 1280, height: 800 } } },
};

/** WebKit's words for a file of the site the robot itself cut short by opening the next screen. */
const CUT_SHORT = /_nuxt\/\S+ due to access control checks|NUXT_E5002/;

/**
 * The same words for a request to the API: "/127.0.0.1:3000/rooms due to access control checks." The
 * menu's figures are asked for only once the locations have answered, so one can leave just as the
 * robot does. WebKit says this of an answer it truly refused, too, but then the request is still
 * open; one cut short is cancelled by now, or left too late for Playwright to have seen it at all.
 */
const REFUSED = /^\/(\S+) due to access control checks/;

/** `ROBOT_WEBKIT_WS` is a WebKit served from elsewhere, for a machine that cannot install one. */
export async function launch(device) {
  if (device === "desktop") return launchChromium();
  const served = process.env.ROBOT_WEBKIT_WS;
  return served ? webkit.connect(served) : webkit.launch();
}

export { chromium };

/**
 * True of this machine and of nothing else: the platform's own status page says that links lead to a
 * local address and that no email leaves, and both are what the robot asked for.
 */
const EXPECTED_HERE = [/SITE_URL este http:\/\/127\.0\.0\.1/, /MAIL_OUTBOX_ENABLED=false/];

/** What a screen says when it draws a value it does not have. */
const HALF_DRAWN = /\bundefined\b|\bNaN\b|Invalid Date|\[object Object\]/;

/**
 * Everything that would make a person say "it's broken", collected from the moment a page opens.
 *
 * The red messages are watched with an observer, not looked for at the end: a toast is gone after a
 * few seconds, and the ones worth catching are the ones nobody was looking at.
 */
export async function openContext(browser, { device, stack }) {
  const problems = [];
  const context = await browser.newContext({
    ...DEVICES[device].options,
    locale: "ro-RO",
    timezoneId: "Europe/Bucharest",
    reducedMotion: "reduce",
  });
  await context.clock.setFixedTime(stack.now());

  const note = (page, what) => {
    if (EXPECTED_HERE.some((expected) => expected.test(what))) return;
    const path = page.url().replace(stack.web, "") || "/";
    if (!problems.some((known) => known.path === path && known.what === what)) {
      problems.push({ device, path, what });
    }
  };

  await context.exposeBinding("__robotSawRed", ({ page }, text) =>
    note(page, `Mesaj roșu: ${text}`)
  );
  await context.addInitScript(() => {
    const seen = new WeakSet();
    const look = () => {
      const cards = document.querySelectorAll(
        '[class~="border-error"], [class~="border-error/25"]'
      );
      const toasts = [...document.querySelectorAll('[data-slot="viewport"] li')].filter((toast) =>
        toast.querySelector('[class*="circle-alert"]')
      );
      for (const red of [...cards, ...toasts]) {
        const text = red.innerText?.replace(/\s+/g, " ").trim();
        if (!text || seen.has(red) || red.matches("input, button, textarea")) continue;
        seen.add(red);
        window.__robotSawRed(text);
      }
    };
    new MutationObserver(look).observe(document, { childList: true, subtree: true });
  });

  // A build file the browser asked for and did not get, with the network's reason: "Failed to fetch
  // dynamically imported module" says which screen stayed empty and never why. On the context, not
  // the page: the service worker makes most of these requests, and only its own carries the reason.
  context.on("requestfailed", (request) => {
    if (!new URL(request.url()).pathname.startsWith("/_nuxt/")) return;
    const reason = request.failure()?.errorText ?? "no reason given";
    const asker = request.serviceWorker() ? "the service worker" : "the page";
    console.log(`${device}: lost ${request.url()}, asked by ${asker}: ${reason}`);
  });

  context.on("page", (page) => {
    const busy = new Set();
    inFlight.set(page, busy);
    const cutShort = (text) => {
      if (CUT_SHORT.test(text)) return true;
      const address = REFUSED.exec(text)?.[1];
      return !!address && ![...busy].some((request) => request.url().endsWith(`/${address}`));
    };
    page.on("console", (message) => {
      // A failed request is reported from the answer itself, with its status and address.
      if (message.type() !== "error" || /^Failed to load resource/.test(message.text())) return;
      if (cutShort(message.text())) return;
      note(page, `Eroare în browser: ${message.text().slice(0, 300)}`);
    });
    page.on(
      "pageerror",
      (error) => !cutShort(error.message) && note(page, `Eroare în browser: ${error.message}`)
    );
    page.on("request", (request) => busy.add(request));
    page.on("requestfinished", (request) => busy.delete(request));
    page.on("requestfailed", (request) => busy.delete(request));
    page.on("response", (response) => {
      const url = response.url();
      // A quarter-hour token that ran out, renewed by the very next request: every day has some.
      if (response.status() < 400 || response.status() === 401) return;
      if (!(url.startsWith(stack.api) || url.startsWith(stack.web))) return;
      const address = url.replace(stack.api, "API ").replace(stack.web, "Site ");
      note(page, `${response.request().method()} ${address} a răspuns ${response.status()}`);
    });
  });

  return { context, problems, note };
}

const QUIET_MS = 200;
const inFlight = new WeakMap();

/** Waits until the screen has said everything it has to say. */
export async function settled(page) {
  // Counted here rather than asked of the browser: moving inside the app loads no new page, so to
  // the browser the network has been idle since the first one.
  const busy = inFlight.get(page) ?? new Set();
  const deadline = Date.now() + 15_000;
  let quietSince = Date.now();
  while (Date.now() - quietSince < QUIET_MS && Date.now() < deadline) {
    await new Promise((done) => setTimeout(done, 25));
    if (busy.size > 0) quietSince = Date.now();
  }
  await page
    .waitForFunction(() => !/Se încarcă/.test(document.body?.innerText ?? ""), undefined, {
      timeout: 10_000,
    })
    .catch(() => {});
}

export async function signIn(page, stack) {
  await page.goto(`${stack.web}/auth/login`);
  await settled(page);
  await page.locator("#auth-username").fill(ADMIN.username);
  await page.locator("#auth-password").fill(ADMIN.password);
  await page.getByLabel("Ține-mă minte").check();
  await page.locator('button[type="submit"]').click();
  await page.waitForURL("**/admin/dashboard");
  await settled(page);
}

/** What is wrong with a screen that has finished drawing, seen from the outside. */
export async function lookAt(page, { phone }) {
  const wrong = [];
  const text = await page.locator("body").innerText();
  if (/Se încarcă/.test(text)) wrong.push("A rămas pe „Se încarcă…”");
  const half = HALF_DRAWN.exec(text);
  if (half) wrong.push(`Pe ecran scrie „${half[0]}”`);
  const failed = /Eroare \d{3}/i.exec(text);
  if (failed) wrong.push(`Pagina de eroare: „${failed[0]}”`);
  if (text.trim().length < 20) wrong.push("Ecranul e gol");
  if (phone) {
    const extra = await page.evaluate(
      () => document.documentElement.scrollWidth - document.documentElement.clientWidth
    );
    if (extra > 1) wrong.push(`Ecranul iese cu ${extra} px în dreapta telefonului`);
  }
  return wrong;
}

/** The share of an image that is not its background: how much is actually drawn there. */
async function inkOf(png) {
  const { width, height } = await sharp(png).metadata();
  // The middle of it: a frame with nothing inside still has corners, and the menu below it.
  const edge = Math.round(Math.min(width, height) * 0.04);
  const { data, info } = await sharp(png)
    .extract({
      left: edge,
      top: edge,
      width: width - 2 * edge,
      height: Math.round(height * 0.8) - edge,
    })
    .greyscale()
    .raw()
    .toBuffer({ resolveWithObject: true });
  const counts = new Uint32Array(256);
  for (let at = 0; at < data.length; at += info.channels) counts[data[at]] += 1;
  return 1 - Math.max(...counts) / (info.width * info.height);
}

/** Less of a sheet covered than this, and it is a blank one. */
const BLANK_BELOW = 0.002;

/** Whether the invoice is drawn on its sheet. No event says that it has been, so it is looked at until it is. */
export async function isDrawn(paper) {
  const deadline = Date.now() + 10_000;
  do {
    if ((await paper.count()) > 0 && (await inkOf(await paper.screenshot())) > BLANK_BELOW)
      return true;
    await new Promise((done) => setTimeout(done, 300));
  } while (Date.now() < deadline);
  return false;
}
