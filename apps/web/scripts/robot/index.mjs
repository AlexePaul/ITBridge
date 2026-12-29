import { existsSync, mkdirSync, readdirSync, rmSync, writeFileSync } from "node:fs";
import { join, resolve } from "node:path";
import { launch, DEVICES } from "./browser.mjs";
import { liveTheMonth } from "./month.mjs";
import { failuresOf, reportPage } from "./report.mjs";
import { openEveryScreen } from "./screens.mjs";
import { startStack } from "./stack.mjs";

/**
 * `pnpm test:month`: a whole month lived through the screens, on a phone and on a
 * computer, with the sums worked out by hand.
 *
 * `ROBOT_DEVICE` is `iphone` or `desktop`; without it both go, side by side.
 * `ROBOT_OUT` is where the report goes (`robot-report/` otherwise). `ROBOT_API_DIR` points at the
 * built `apps/api` of another checkout: the new site against the API that is still in production.
 */
/** What says that a folder is the robot's to empty. */
const MARK = "robot.txt";

const only = process.env.ROBOT_DEVICE;
if (only && !DEVICES[only])
  throw new Error(`Unknown ROBOT_DEVICE: ${only}. Use iphone or desktop.`);
const out = resolve(process.env.ROBOT_OUT ?? "robot-report");
if (existsSync(out) && readdirSync(out).length > 0 && !existsSync(join(out, MARK))) {
  throw new Error(
    `${out} has files in it that are not the robot's. Give ROBOT_OUT another folder.`
  );
}
rmSync(out, { recursive: true, force: true });
mkdirSync(out, { recursive: true });
writeFileSync(join(out, MARK), "This folder is emptied by every run of the robot.\n");

/** One device from start to end. What stops it is one more failure in the report, never the end of it. */
async function run(device) {
  const result = {
    device,
    month: { steps: [], sums: [], problems: [] },
    screens: { opened: 0, skipped: [], problems: [] },
    broken: [],
  };
  let stack, browser;
  try {
    stack = await startStack({
      out: join(out, `${device}-logs`),
      at: "2027-01-02T10:00",
      name: device,
      apiDir: process.env.ROBOT_API_DIR,
    });
    browser = await launch(device);
    result.month = await liveTheMonth(browser, { device, stack, out });
    result.screens = await openEveryScreen(browser, { device, stack });
    // Work nobody is looking at while it fails: a job of the API leaves a row here and no red card.
    const errors = await stack.query("SELECT origin, message FROM error_reports");
    result.broken.push(
      ...errors.map(({ origin, message }) => `Eroare pe server, ${origin}: ${message}`)
    );
  } catch (error) {
    result.broken.push(`Robotul s-a oprit: ${error.message}`);
  } finally {
    await browser?.close();
    await stack?.stop();
  }
  return result;
}

const runs = await Promise.all((only ? [only] : Object.keys(DEVICES)).map(run));
const on = new Date().toLocaleString("ro-RO", {
  timeZone: "Europe/Bucharest",
  dateStyle: "long",
  timeStyle: "short",
});
writeFileSync(join(out, "raport.html"), reportPage(runs, { out, on }));

for (const result of runs) {
  const failures = failuresOf(result);
  const checks = result.month.steps.reduce((sum, step) => sum + step.checks.length, 0);
  console.log(
    `${result.device}: ${result.month.steps.length} steps, ${checks} checks, ${result.screens.opened} screens, ${failures.length} failed`
  );
  for (const failure of failures) console.error(`  ✗ ${failure}`);
  if (failures.length > 0) process.exitCode = 1;
}
console.log(`Report: ${join(out, "raport.html")}`);
// Anything a half-started run left open would keep the process waiting for it.
process.exit();
