import { mkdirSync, rmSync, writeFileSync } from "node:fs";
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
const only = process.env.ROBOT_DEVICE;
if (only && !DEVICES[only])
  throw new Error(`Unknown ROBOT_DEVICE: ${only}. Use iphone or desktop.`);
const out = resolve(process.env.ROBOT_OUT ?? "robot-report");
rmSync(out, { recursive: true, force: true });
mkdirSync(out, { recursive: true });

async function run(device) {
  const stack = await startStack({
    out: join(out, `${device}-logs`),
    at: "2027-01-02T10:00",
    name: device,
    apiDir: process.env.ROBOT_API_DIR,
  });
  let browser;
  try {
    browser = await launch(device);
    const month = await liveTheMonth(browser, { device, stack, out });
    const screens = await openEveryScreen(browser, { device, stack });
    return { device, month, screens };
  } finally {
    await browser?.close();
    await stack.stop();
  }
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
