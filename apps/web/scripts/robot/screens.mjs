import { readdirSync } from "node:fs";
import { join, relative } from "node:path";
import { inkOf, lookAt, openContext, settled, signIn } from "./browser.mjs";

/**
 * Opens every screen of the admin area, the way a link or a bookmark opens it, and reports what a
 * person would call broken.
 *
 * The list comes from the files under `app/pages/admin`, so a new screen is opened without anybody
 * adding it here. One that needs an id gets the first row the school has; with no such row it is
 * named in `skipped`, never dropped in silence.
 */
const PAGES = join(process.cwd(), "app", "pages");
const AT_ONCE = 4;

/** A page of an invoice shows a drawing of paper; less ink than this and it is a blank sheet. */
const BLANK_BELOW = 0.002;

function screens() {
  return readdirSync(join(PAGES, "admin"), { recursive: true, withFileTypes: true })
    .filter((entry) => entry.isFile() && entry.name.endsWith(".vue"))
    .map((entry) => `/${relative(PAGES, join(entry.parentPath, entry.name))}`)
    .map((file) => file.replace(/\.vue$/, "").replace(/\/index$/, ""))
    .sort();
}

const FIRST = {
  childId: "SELECT min(id) AS value FROM children",
  groupId: "SELECT min(id) AS value FROM groups",
  profileId: "SELECT min(id) AS value FROM profiles",
  locationId: "SELECT min(id) AS value FROM locations",
  invoiceId: `SELECT min(id) AS value FROM invoices WHERE amount > 0`,
  month: `SELECT max("monthIssued") AS value FROM invoices`,
  // `orar/anunta/[id]`, the only screen that calls its parameter that.
  id: "SELECT min(id) AS value FROM class_sessions WHERE status = 'cancelled'",
};

export async function openEveryScreen(browser, { device, stack }) {
  const values = {};
  for (const [name, sql] of Object.entries(FIRST)) values[name] = (await stack.query(sql))[0].value;

  const skipped = [];
  const queue = [];
  for (const route of screens()) {
    const missing = [...route.matchAll(/\[(\w+)\]/g)].filter(([, name]) => values[name] == null);
    if (missing.length > 0) skipped.push(route);
    else queue.push(route.replace(/\[(\w+)\]/g, (_, name) => values[name]));
  }

  const { context, problems, note } = await openContext(browser, { device, stack });
  await signIn(await context.newPage(), stack);

  const opened = queue.length;
  const visit = async () => {
    const page = await context.newPage();
    for (let path = queue.shift(); path; path = queue.shift()) {
      await page.goto(`${stack.web}${path}`);
      await settled(page);
      for (const wrong of await lookAt(page, { phone: device === "iphone" })) note(page, wrong);
      if (path.endsWith("/pdf")) await checkPaper(page, note);
    }
  };
  await Promise.all(Array.from({ length: AT_ONCE }, visit));
  await context.close();
  return { opened, skipped, problems };
}

/** The invoice on the screen has to be a drawn sheet: a frame that loaded can still be white. */
export async function checkPaper(page, note) {
  const paper = page.locator("main iframe, main canvas, main img, iframe, canvas").first();
  if ((await paper.count()) === 0) return note(page, "Previzualizarea facturii lipsește");
  // Long enough for a viewer to draw; there is no event that says it has.
  await page.waitForTimeout(1_500);
  const ink = await inkOf(await paper.screenshot());
  if (ink < BLANK_BELOW) note(page, "Previzualizarea facturii e o foaie albă");
}
