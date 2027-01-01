import { createRequire } from "node:module";
import { readdirSync, readFileSync } from "node:fs";
import { dirname, join, relative } from "node:path";
import { keyboardProblemsOn } from "./keyboard.mjs";
import { launchChromium, publicPaths, startPreviewServer, stubGoogleMap } from "./preview-site.mjs";

/**
 * The other half of E18/S6 — the same check, behind the login.
 *
 * `check-a11y.mjs` has guarded the public pages since the story's first half. Everything after
 * `/auth/login` was never measured at all, which the epic said out loud and deferred until S4 and
 * S5 had rewritten the screens. They have. The first run found **80 violations across 36 screens**,
 * and not one of them belonged to the screen it appeared on: six Nuxt UI colour tokens left at
 * their ramp's 500, a calendar wash at 2.12:1, four controls with no accessible name, and every
 * `AdminTable` row announcing itself as a button while containing buttons of its own. Four causes,
 * eighty symptoms — which is exactly the arithmetic that makes a gate worth its runtime, and
 * exactly the arithmetic nobody can do by looking.
 *
 * What it costs is the reason it did not exist earlier: the public check needs a built site and
 * nothing else, while this one needs a database, a seed and an API that answers, because a screen
 * with no data on it is not the screen anybody uses. That is a whole second CI job. It buys a
 * guarantee the public half cannot give — the shared admin components are used by 44 of the 51
 * screens, so a token edited once is 44 screens changed at once, in a place no reviewer opens.
 *
 * **The routes come from the filesystem, not from a list in here** — the same property the public
 * check gets from the sitemap, by the only route available on this side. `app/pages/admin/**` holds
 * the screens; a new one is checked without anybody remembering to add it
 * twice, and adding it to a list is precisely the step that gets skipped.
 *
 * **Parameterised routes are named, not dropped.** A path with a `[param]` in it cannot be visited
 * without knowing an id that exists, and inventing one would check an error page. They are printed
 * at the end with a count, so the gap is a number somebody can read rather than a silence.
 *
 * Both colour schemes, `prefers-reduced-motion: reduce`, WCAG 2.0 and 2.1 at A and AA, and
 * `best-practice` deliberately left out — all four for the reasons written up in `check-a11y.mjs`,
 * which owns them.
 *
 * **And the keyboard, the half axe cannot see.** The light pass signs in and out with the keyboard
 * alone, which is the story's acceptance line, and walks every screen with Tab (`keyboard.mjs`).
 */

/** WCAG 2.0 and 2.1, levels A and AA — the standard the story names. */
const TAGS = ["wcag2a", "wcag2aa", "wcag21a", "wcag21aa"];

const PORT = Number(process.env.A11Y_AUTH_PORT ?? 3124);

/**
 * The seed's admin. The password is in the repo already (`apps/api/src/seed/seed.ts`), so hiding it
 * here would be theatre; the variables exist so a database seeded with `SEED_PASSWORD` can be used
 * instead of a fresh local one.
 */
const USERNAME = process.env.A11Y_AUTH_USER ?? "admin";
const PASSWORD = process.env.A11Y_AUTH_PASSWORD ?? "parola123";

const PAGES_ROOT = join(process.cwd(), "app", "pages");

/** The two trees that live behind the login. `auth/` is public and `check-a11y.mjs` has it. */
const AREAS = ["admin"];

const require = createRequire(import.meta.url);
const AXE_SOURCE = readFileSync(join(dirname(require.resolve("axe-core")), "axe.min.js"), "utf8");

/** Every `.vue` under `dir`, as paths relative to `app/pages`. */
function pageFiles(dir) {
  const out = [];
  for (const entry of readdirSync(dir, { withFileTypes: true })) {
    const full = join(dir, entry.name);
    if (entry.isDirectory()) out.push(...pageFiles(full));
    else if (entry.name.endsWith(".vue")) out.push(relative(PAGES_ROOT, full));
  }
  return out;
}

/** Every screen, as a route path — `[param]` segments still in place. */
function allRoutes() {
  const out = [];
  for (const area of AREAS) {
    for (const file of pageFiles(join(PAGES_ROOT, area)).sort()) {
      out.push("/" + file.replace(/\.vue$/, "").replace(/\/index$/, ""));
    }
  }
  return out;
}

/**
 * Where each `[param]` gets a value that exists.
 *
 * A screen that takes an id cannot be visited blind, and inventing one checks an error page rather
 * than the screen. Fourteen of them were simply listed as uncovered — honest, but
 * `/admin/children/[childId]/edit` is opened every day, so "we do not check the ones people use"
 * is a poor place to stop. Asking the API for one real id each turns the whole set into ordinary
 * screens.
 *
 * The first row of each collection, not a random one: a run that checks a different screen every
 * time reports a different answer every time, and the first failure would be unreproducible.
 */
const PARAM_SOURCES = {
  childId: { path: "/children", read: (row) => row.id },
  groupId: { path: "/groups", read: (row) => row.id },
  profileId: { path: "/profiles", read: (row) => row.id },
  locationId: { path: "/locations", read: (row) => row.id },
  invoiceId: { path: "/invoices", read: (row) => row.id },
  month: { path: "/invoices", read: (row) => row.monthIssued },
};

async function resolveParams() {
  const apiBase = process.env.API_BASE;
  const auth = await fetch(`${apiBase}/auth/login`, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ username: USERNAME, password: PASSWORD }),
  });
  if (!auth.ok) throw new Error(`Signing in to read sample ids answered ${auth.status}.`);
  const { accessToken } = await auth.json();

  const collections = new Map();
  const values = {};
  for (const [param, { path, read }] of Object.entries(PARAM_SOURCES)) {
    if (!collections.has(path)) {
      const res = await fetch(`${apiBase}${path}`, {
        headers: { Authorization: `Bearer ${accessToken}` },
      });
      collections.set(path, res.ok ? await res.json() : []);
    }
    const rows = collections.get(path);
    const value = Array.isArray(rows) && rows.length ? read(rows[0]) : undefined;
    if (value !== undefined && value !== null) values[param] = String(value);
  }
  return values;
}

/**
 * The screens, split into the ones a URL can be built for and the ones it cannot.
 *
 * A path stays uncovered only when its parameter has no value to stand in — an empty seed, or a
 * `[param]` nothing in `PARAM_SOURCES` knows about. Either way it is named and counted rather than
 * dropped, so the gap is a number somebody can read.
 */
function routes(params) {
  const visitable = [];
  const parameterised = [];
  for (const route of allRoutes()) {
    const names = [...route.matchAll(/\[(\w+)\]/g)].map((m) => m[1]);
    if (names.length === 0) {
      visitable.push({ route, path: route });
      continue;
    }
    if (names.every((name) => params[name])) {
      const path = names.reduce((acc, name) => acc.replace(`[${name}]`, params[name]), route);
      visitable.push({ route, path });
    } else {
      parameterised.push(route);
    }
  }
  return { visitable, parameterised };
}

/**
 * Signs the context in and leaves the tokens in its cookie jar, so every page after this one is
 * simply visited.
 *
 * The wait is for the cookie, not for a URL. Login lands on `/admin/dashboard` for
 * this account — but waiting on that address would tie this gate to wherever login decides to send
 * people, and what has to be true before the next page is visited is that there are tokens, not
 * that some particular screen drew. A wrong password would otherwise scan every screen's login
 * form and report them all clean.
 *
 * **The three ways this fails look identical from here**, so the failure says which one it was.
 * A dead API, a rejected password and a blocked origin all end the same way — no cookie — and the
 * third is the one that will catch people out: the preview server answers on `127.0.0.1`, so the
 * browser's origin is `http://127.0.0.1:<port>`, and unless that exact string is in the API's
 * `CORS_ORIGINS` every call is refused by the browser before the API ever hears it. Nothing is
 * logged server-side, because nothing reached the server.
 */
async function signIn(context, base) {
  const page = await context.newPage();
  const consoleErrors = [];
  const requestFailures = [];
  let loginStatus = null;

  page.on("console", (message) => {
    if (message.type() === "error") consoleErrors.push(message.text().slice(0, 300));
  });
  page.on("requestfailed", (request) => {
    requestFailures.push(`${request.url()} — ${request.failure()?.errorText ?? "failed"}`);
  });
  page.on("response", (response) => {
    // The method matters: a blocked call still gets a 200 to its OPTIONS preflight, and reading
    // that as "the API answered" points the diagnosis at the wrong half.
    if (response.url().endsWith("/auth/login") && response.request().method() === "POST") {
      loginStatus = response.status();
    }
  });

  try {
    await page.goto(`${base}/auth/login`, { waitUntil: "load" });
    await page.locator("#auth-username").fill(USERNAME);
    await page.locator("#auth-password").fill(PASSWORD);
    await page.locator('button[type="submit"]').first().click();

    const deadline = Date.now() + 30_000;
    while (Date.now() < deadline) {
      if ((await context.cookies()).some((cookie) => cookie.name === "accessToken")) return;
      await page.waitForTimeout(250);
    }

    const apiBase = process.env.API_BASE ?? "(API_BASE unset)";
    const diagnosis =
      loginStatus === null
        ? `The login request never got an answer. Either nothing is listening on ${apiBase}, or the browser refused to send it: this page is served from ${base}, so that exact origin has to be in the API's CORS_ORIGINS.`
        : loginStatus === 401
          ? `The API answered 401, so it is running and the credentials are wrong. Seed it with \`pnpm seed\`, or set A11Y_AUTH_USER and A11Y_AUTH_PASSWORD.`
          : `The API answered ${loginStatus}.`;

    throw new Error(
      [
        `Signing in as "${USERNAME}" left no access token after 30s.`,
        diagnosis,
        requestFailures.length ? `Failed requests: ${requestFailures.slice(0, 3).join(" | ")}` : "",
        consoleErrors.length ? `Console: ${consoleErrors.slice(0, 3).join(" | ")}` : "",
      ]
        .filter(Boolean)
        .join("\n  ")
    );
  } finally {
    await page.close();
  }
}

/**
 * Presses Tab until focus is on the element `matches` accepts, and says whether it got there.
 *
 * Tab and nothing else — no `click`, no `fill`, no `focus()`. Each of those would pass on a form
 * the keyboard cannot use, which is the one thing these two flows exist to catch.
 */
async function tabTo(page, matches, maxPresses) {
  for (let press = 0; press < maxPresses; press++) {
    await page.keyboard.press("Tab");
    if (await page.evaluate(matches)) return true;
  }
  return false;
}

async function waitForAccessToken(context, present) {
  const deadline = Date.now() + 30_000;
  while (Date.now() < deadline) {
    const has = (await context.cookies()).some((cookie) => cookie.name === "accessToken");
    if (has === present) return true;
    await new Promise((resolve) => setTimeout(resolve, 250));
  }
  return false;
}

function keyboardFlowProblem(id, help, summary) {
  return [{ id, impact: "serious", help, nodes: [{ target: "keyboard", summary }], total: 1 }];
}

/**
 * Signs in with the keyboard alone — the acceptance line of E18/S6 that nothing checked: "un flux
 * complet de autentificare se parcurge doar din tastatură".
 *
 * From the top of the login page: Tab to the username, type it, Tab to the password, type it, Enter.
 * A failure is reported, and the run then signs in the ordinary way, so one broken form does not
 * hide every other screen's result behind it.
 */
async function signInByKeyboard(context, base) {
  const page = await context.newPage();
  const failed = (summary) =>
    keyboardFlowProblem(
      "keyboard-sign-in",
      "Signing in cannot be done with the keyboard alone",
      summary
    );
  try {
    await page.goto(`${base}/auth/login`, { waitUntil: "load" });
    await page.waitForLoadState("networkidle", { timeout: 15_000 }).catch(() => {});
    if (!(await tabTo(page, () => document.activeElement?.id === "auth-username", 40))) {
      return failed("Tab from the top of the page never reached the username field.");
    }
    await page.keyboard.type(USERNAME);
    if (!(await tabTo(page, () => document.activeElement?.id === "auth-password", 5))) {
      return failed("The password field is not among the next few stops after the username.");
    }
    await page.keyboard.type(PASSWORD);
    await page.keyboard.press("Enter");
    if (await waitForAccessToken(context, true)) return [];
    return failed("Enter in the password field did not sign in: no access token after 30s.");
  } finally {
    await page.close();
  }
}

/**
 * The other end of the same flow: from a signed-in screen to signed out, with Tab and Enter.
 *
 * Run last, because it ends the session every screen before it relied on.
 */
async function signOutByKeyboard(context, base) {
  const page = await context.newPage();
  const failed = (summary) =>
    keyboardFlowProblem(
      "keyboard-sign-out",
      "Signing out cannot be done with the keyboard alone",
      summary
    );
  try {
    await page.goto(`${base}/admin/dashboard`, { waitUntil: "load" });
    await page.waitForLoadState("networkidle", { timeout: 15_000 }).catch(() => {});
    const onSignOut = () => document.activeElement?.textContent?.trim() === "Ieșire";
    if (!(await tabTo(page, onSignOut, 150))) {
      return failed("Tab from the top of the dashboard never reached the sign-out button.");
    }
    await page.keyboard.press("Enter");
    if (await waitForAccessToken(context, false)) return [];
    return failed("Enter on the sign-out button left the access token in place.");
  } finally {
    await page.close();
  }
}

/**
 * Prints a build file the browser asked for and did not get, with the network's reason.
 *
 * "Failed to fetch dynamically imported module" and "did not report that it had finished hydrating"
 * are both what a lost file looks like from the page, and neither says why it was lost. This is the
 * line to read when one of them turns up. It fails nothing by itself: a file that arrived on the
 * second attempt is a screen that works. On the context, not the page: the service worker makes
 * most of these requests, and only its own carries the real reason.
 *
 * Returns how many the browser itself cancelled so far (`net::ERR_ABORTED`).
 */
function noteLostScripts(context) {
  let cancelled = 0;
  context.on("requestfailed", (request) => {
    if (!new URL(request.url()).pathname.startsWith("/_nuxt/")) return;
    const reason = request.failure()?.errorText ?? "no reason given";
    if (reason === "net::ERR_ABORTED") cancelled++;
    console.log(`      lost ${request.url()}: ${reason}`);
  });
  return () => cancelled;
}

/**
 * Runs a check, and once more when it found problems on a page whose build file the browser had
 * cancelled. That happens between one tab closing and the next opening, about once in a thousand
 * page loads, and it stopped production deploys on trees that had already passed. A file that is
 * missing or broken answers with a status, never `ERR_ABORTED`, so it is not looked at again; and
 * whatever the second look finds is reported.
 */
async function againIfCancelled(cancelledSoFar, check) {
  const before = cancelledSoFar();
  const outcome = await check().catch((error) => ({ error }));
  const clean = Array.isArray(outcome) && outcome.length === 0;
  if (!clean && cancelledSoFar() > before) {
    console.log("      the browser cancelled that file, so the screen is opened once more");
    return check();
  }
  if (!Array.isArray(outcome)) throw outcome.error;
  return outcome;
}

async function violationsOn(context, base, path, { keyboard = false } = {}) {
  const page = await context.newPage();
  // Collected from the moment the page exists, because the ones worth catching happen during
  // hydration — before anything this function does afterwards could observe them.
  const runtimeErrors = [];
  page.on("console", (message) => {
    if (message.type() === "error" && isTheScreensOwn(message.text()))
      runtimeErrors.push(message.text());
  });
  page.on("pageerror", (error) => runtimeErrors.push(error.message));
  try {
    const response = await page.goto(`${base}${path}`, { waitUntil: "load" });
    if (!response || !response.ok()) {
      throw new Error(`${path} answered ${response ? response.status() : "nothing"}`);
    }
    // These screens fetch after hydration and render nothing until the answer arrives, so the wait
    // is for the network to go quiet rather than for `load`. The timeout is swallowed because a
    // slow screen is still worth measuring — and the check below is what makes that safe.
    await page.waitForLoadState("networkidle", { timeout: 15_000 }).catch(() => {});

    // A screen still on `AdminLoading` has nothing on it, and nothing has no violations: it would
    // report `ok` and mean it, which is the one shape of green this file exists to avoid.
    //
    // **Shown to fire before being trusted.** Hanging one endpoint — the promise never resolves,
    // rather than failing, which would draw the error card instead — leaves `/admin/children` on
    // "Se încarcă…" with zero rows, and the predicate returns true. Two earlier attempts blocked
    // every call instead, which took the token refresh with them: the app decided the session was
    // gone, redirected to the login page, and the predicate was only ever observed returning false.
    // A guard that has only been seen not firing is not a guard.
    const stillLoading = await page.evaluate(() =>
      [...document.querySelectorAll('[role="status"]')].some((el) =>
        /Se încarcă/.test(el.textContent ?? "")
      )
    );
    if (stillLoading) {
      throw new Error(
        `${path} was still loading after 15s, so there was nothing on it to check. A screen that renders no content cannot fail an accessibility rule — reporting it as ok would be the check reporting on itself.`
      );
    }

    await page.addScriptTag({ content: AXE_SOURCE });
    const violations = await page.evaluate(async (tags) => {
      const result = await window.axe.run(document, {
        runOnly: { type: "tag", values: tags },
        // The office's app does not zoom, by the school's decision (`shared/app-viewport.ts`). The
        // public pages are measured by `check-a11y.mjs`, where the rule stays on.
        rules: { "meta-viewport": { enabled: false } },
      });
      return result.violations.map((violation) => ({
        id: violation.id,
        impact: violation.impact,
        help: violation.help,
        nodes: violation.nodes
          .slice(0, 5)
          .map((node) => ({ target: node.target.join(" "), summary: node.failureSummary })),
        total: violation.nodes.length,
      }));
    }, TAGS);

    return [
      ...violations,
      ...(await nameProblemsOn(page)),
      ...(keyboard ? await keyboardProblemsOn(page) : []),
      ...runtimeProblems(runtimeErrors),
    ];
  } finally {
    await page.close();
  }
}

/**
 * Anything the screen wrote to the console while it was being looked at.
 *
 * Not an accessibility rule, and it lives here for one reason: this is the only thing that opens
 * all fifty-one screens in a real browser on a real build, and a second run of the same set to
 * read the same console would double the slowest job in CI for nothing.
 *
 * It was added after a pass that drove the screens by hand found two errors nobody could have read
 * out of the source, both of which had been shipping for a while:
 *
 * - **A hydration mismatch on every screen behind the login.** Authentication is client-only, so
 *   the server rendered the admin shell with the parent's menu and the browser hydrated the real
 *   one over it. Vue patches the text and leaves the attributes, so the sidebar carried an entry
 *   labelled "Rapoarte" whose `href` was `/` — a left click worked, ctrl-click and "open in new
 *   tab" went to the public home page. Fixed by not rendering those routes on the server at all.
 * - **A select item with an empty value**, which reka-ui refuses to render. The option was simply
 *   missing from the menu, while the trigger still displayed its label: an admin who filtered the
 *   leads list by one state had no way back to "Toate stările" short of reloading.
 *
 * Neither is visible to axe, neither shows up in a screenshot, and neither breaks a test that
 * asserts on data. Both write to the console every single time.
 */
/**
 * The public pages, opened by somebody who is signed in — a reader the public checks never are.
 *
 * `check-a11y.mjs`, `check-third-party.mjs` and `check-links.mjs` all visit the site anonymously,
 * which is how the server renders it. A signed-in visitor gets a different client from the same
 * HTML: the auth plugin has set the user before hydration, so anything on a public page that asks
 * who is signed in answers differently in the browser than it did on the server. The navbar did,
 * and hydration kept the server's attributes under the client's text — "Contul meu" linking to
 * `/proba` on every public page, for every signed-in family, and the only trace was one line in
 * the console. This is the one place that already signs in, so it reads that console too.
 *
 * No axe here: the public job measures these pages, and the markup a signed-in visitor gets after
 * the switch is the navbar alone. What this adds is the console, on the pages that job cannot see
 * this way.
 */
async function signedInProblemsOn(context, base, path) {
  const page = await context.newPage();
  const runtimeErrors = [];
  page.on("console", (message) => {
    if (message.type() === "error" && isTheScreensOwn(message.text()))
      runtimeErrors.push(message.text());
  });
  page.on("pageerror", (error) => runtimeErrors.push(error.message));
  try {
    const response = await page.goto(`${base}${path}`, { waitUntil: "load" });
    if (!response || !response.ok()) {
      throw new Error(`${path} answered ${response ? response.status() : "nothing"}`);
    }
    await page.waitForLoadState("networkidle", { timeout: 15_000 }).catch(() => {});
    return runtimeProblems(runtimeErrors);
  } finally {
    await page.close();
  }
}

/**
 * A request that failed is not this check's business.
 *
 * This job has no object storage — `seedProjects` asks and skips the files — so whatever reads a
 * stored file answers an error here and will keep doing so, and a machine behind a proxy fails whatever it is not
 * allowed to reach. Neither says anything about the code. What is left is the screen's own
 * JavaScript: an exception, a Vue warning about hydration, a component refusing its props — the
 * things that are true on every machine and only visible here.
 *
 * A screen left unusable by a failed request is already covered, by the loading check above.
 */
function isTheScreensOwn(text) {
  return !/^Failed to load resource|net::ERR_/.test(text);
}

function runtimeProblems(messages) {
  return [...new Set(messages)].map((text) => ({
    id: "runtime-error",
    impact: "serious",
    help: "The screen wrote an error to the browser console",
    nodes: [{ target: "console", summary: text.slice(0, 400) }],
    total: 1,
  }));
}

/**
 * The two things wrong with a control's name that axe will never tell you about.
 *
 * Axe asks whether a control **has** a name, and stops there. Both of these passed it on every
 * screen and neither is usable:
 *
 * - **An `aria-label` repeated across the screen.** Twenty rows named "Acțiuni", three date pickers
 *   named "Alege data din calendar", fourteen buttons named "Luna anterioară" — read out as a list
 *   of controls, that is fourteen identical entries and no way to pick one. Every instance was a
 *   component drawn in a loop, which is why reading the source finds none of it.
 * - **A name in English.** Everything a user sees is Romanian, and a default label from a
 *   dependency is still a label somebody hears. reka-ui's combobox trigger says "Show popup", and
 *   it reached **44 screens** through one unlabelled `USelectMenu` in the admin navbar. Nothing in
 *   this repo said "Show popup"; grep could not have found it.
 *
 * **Scope: `aria-label` only, deliberately, not the full accessible name.** That is the case where
 * the name is the reader's *whole* share of the control — an icon button, a combobox trigger —
 * so a repeat there leaves nothing to tell two of them apart. Two buttons that repeat their own
 * visible text sit in rows a reader can see, and flagging those would fire on every table in the
 * app for something nobody is actually stuck on.
 *
 * They are returned in the same shape as an axe violation so the reporting downstream does not
 * need to know the difference — a control nobody can tell apart from another is an accessibility
 * failure whether or not a rule engine has a rule for it.
 */
async function nameProblemsOn(page) {
  return await page.evaluate(() => {
    const ENGLISH =
      /^(Show popup|Open|Close|Toggle|Select|Search|No data|Previous|Next|Submit|Clear|Menu|Loading|day|month|year|hour|minute|second|Notifications)\b/i;
    const SELECTOR =
      'button, a[aria-label], [role="button"], [role="switch"], [role="checkbox"], [role="combobox"]';
    // Checked for English only. A date field's segments repeat by design — every date field has a
    // "ziua" — and the notifications region is there, empty and without a box, before any toast:
    // reka-ui named both in English until the patch in `patches/`, and nothing else would notice
    // the patch going missing after an upgrade.
    const ENGLISH_ONLY = '[role="spinbutton"], [role="region"]';

    const labelOf = (el) => (el.getAttribute("aria-label") ?? "").trim();
    const named = [...document.querySelectorAll(SELECTOR)]
      .filter((el) => el.offsetParent !== null || el.getClientRects().length > 0)
      .map(labelOf)
      .filter(Boolean);
    const namedForLanguage = [
      ...named,
      ...[...document.querySelectorAll(ENGLISH_ONLY)].map(labelOf).filter(Boolean),
    ];

    const out = [];

    const counts = new Map();
    for (const name of named) counts.set(name, (counts.get(name) ?? 0) + 1);
    const repeated = [...counts].filter(([, n]) => n > 1);
    if (repeated.length > 0) {
      out.push({
        id: "duplicate-control-name",
        impact: "serious",
        help: "Two or more controls on this screen answer to the same name",
        nodes: repeated
          .slice(0, 5)
          .map(([name, n]) => ({ target: `aria-label="${name}"`, summary: `${n} controls` })),
        total: repeated.length,
      });
    }

    const english = [...new Set(namedForLanguage.filter((name) => ENGLISH.test(name)))];
    if (english.length > 0) {
      out.push({
        id: "english-control-name",
        impact: "serious",
        help: "A control is named in English; everything a user hears or reads is Romanian",
        nodes: english.slice(0, 5).map((name) => ({ target: `aria-label="${name}"`, summary: "" })),
        total: english.length,
      });
    }

    return out;
  });
}

/**
 * Asks the API, in one request, whether it will accept calls from the origin this run serves on.
 *
 * Worth the extra round trip because the failure it catches is otherwise a 30-second timeout with
 * no cause in it, and because the cause is nearly always the same: `CORS_ORIGINS` names the dev
 * server's port, this check serves the built site on another one, and the browser refuses every
 * call before the API hears about it. Nothing appears in the API log, because nothing arrived.
 */
async function assertApiAcceptsOrigin(origin) {
  const apiBase = process.env.API_BASE;
  if (!apiBase) {
    throw new Error(
      "API_BASE is unset, so the screens would load with nothing on them. This check reads them with data."
    );
  }

  let response;
  try {
    response = await fetch(`${apiBase}/auth/login`, {
      method: "OPTIONS",
      headers: {
        Origin: origin,
        "Access-Control-Request-Method": "POST",
        "Access-Control-Request-Headers": "content-type",
      },
      signal: AbortSignal.timeout(5000),
    });
  } catch (cause) {
    throw new Error(
      `Nothing answered at ${apiBase}. Start the API and seed it — this check reads the screens with data on them, and a screen with none is not the screen anybody uses.`,
      { cause }
    );
  }

  const allowed = response.headers.get("access-control-allow-origin");
  if (allowed !== origin && allowed !== "*") {
    throw new Error(
      `The API at ${apiBase} will not accept calls from ${origin} (it allows ${allowed ?? "no origin at all"}).\n  ` +
        `Every call the browser makes would be refused before the API heard it, so nothing would appear in its log.\n  ` +
        `Add that origin to CORS_ORIGINS for the run: CORS_ORIGINS=${origin} on the API process.`
    );
  }
}

async function main() {
  const params = await resolveParams();
  const { visitable, parameterised } = routes(params);
  if (visitable.length === 0) {
    throw new Error(
      "No authenticated screens were found under app/pages/admin, so there is nothing to check — that is itself a failure."
    );
  }

  const { base, stop } = await startPreviewServer(PORT);
  try {
    await assertApiAcceptsOrigin(base);
  } catch (error) {
    stop();
    throw error;
  }

  let browser;
  let failures = 0;
  let failedPages = 0;
  let publicPagesRead = 0;

  const report = (label, violations) => {
    if (violations.length === 0) {
      console.log(`  ok  ${label}`);
      return;
    }
    failures += violations.reduce((sum, violation) => sum + violation.total, 0);
    failedPages += 1;
    console.error(`FAIL  ${label}`);
    for (const violation of violations) {
      console.error(
        `        ${violation.id} [${violation.impact}] — ${violation.help} (${violation.total} node(s))`
      );
      for (const node of violation.nodes) {
        console.error(`          ${node.target}`);
        if (node.summary)
          console.error(`            ${node.summary.replace(/\n/g, "\n            ")}`);
      }
    }
  };

  try {
    browser = await launchChromium();

    for (const colorScheme of ["light", "dark"]) {
      const context = await browser.newContext({ colorScheme, reducedMotion: "reduce" });
      await stubGoogleMap(context);
      const cancelledSoFar = noteLostScripts(context);
      // The keyboard is checked once, in the light pass: what it reaches and in what order does
      // not change with the palette, and a walk of every screen is the slowest thing here.
      const keyboard = colorScheme === "light";
      if (keyboard) {
        const signInProblems = await signInByKeyboard(context, base);
        report("/auth/login (keyboard only)", signInProblems);
        if (signInProblems.length > 0) await signIn(context, base);
      } else {
        await signIn(context, base);
      }
      for (const { route, path } of visitable) {
        // The route, not the resolved path: `/admin/children/[childId]/edit` is the thing that
        // failed, and the id it happened to be checked with is noise in a diff.
        report(
          `${route} (${colorScheme})`,
          await againIfCancelled(cancelledSoFar, () =>
            violationsOn(context, base, path, { keyboard })
          )
        );
      }
      // Once, not per scheme: what differs for a signed-in reader of a public page is who they
      // are, not the palette — and the public job already reads every page in both.
      if (keyboard) {
        const paths = await publicPaths(base);
        publicPagesRead = paths.length;
        for (const path of paths) {
          report(
            `${path} (public, signed in)`,
            await againIfCancelled(cancelledSoFar, () => signedInProblemsOn(context, base, path))
          );
        }
        report("sign-out (keyboard only)", await signOutByKeyboard(context, base));
      }
      await context.close();
    }
  } finally {
    await browser?.close();
    stop();
  }

  if (parameterised.length > 0) {
    console.log(
      `\n${parameterised.length} screen(s) have a parameter nothing could stand in for, and were not visited: ${parameterised.join(", ")}`
    );
  }

  if (failures > 0) {
    console.error(
      `\n${failures} accessibility violation(s) on ${failedPages} screen(s). Each one is something somebody cannot use.`
    );
    process.exitCode = 1;
    return;
  }
  console.log(
    `\nNo accessibility violations on ${visitable.length} authenticated screens, in either colour scheme;` +
      ` every one walked with Tab, and signed into and out of with the keyboard alone;` +
      ` and nothing in the console on ${publicPagesRead} public pages read signed in.`
  );
}

await main();
