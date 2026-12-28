import { pathToFileURL } from "node:url";

/**
 * Holds the production site back until the API runs the same commit.
 *
 * One push to `release/prod` releases both halves, and they do not take the same time: Vercel had
 * the new site up in about two minutes, the API followed after CI, the backup and the migrations,
 * eight to twelve minutes later. In between, every screen of the release asked an API that did not
 * have its routes yet, and the office read „Nu am găsit ce ai cerut" on one screen after another
 * (28 December 2026). Vercel publishes a build when its command ends, so waiting here is what puts
 * the two in order.
 *
 * Only on Vercel, and only for production: a preview, CI and a laptop return at once.
 *
 * **It never fails the build.** An API deploy that failed, or an API that is down, must not hold
 * the public site hostage: after the limit the site is published anyway, with a line saying so.
 * The limit stays under Vercel's 45 minutes for a whole build.
 */
export const LIMIT_MS = 25 * 60 * 1000;
export const POLL_MS = 10 * 1000;

export async function waitForApi({
  env,
  fetch = globalThis.fetch,
  sleep = (ms) => new Promise((resolve) => setTimeout(resolve, ms)),
  now = Date.now,
  log = console.log,
}) {
  const commit = env.VERCEL_GIT_COMMIT_SHA;
  if (env.VERCEL_ENV !== "production" || !commit || !env.API_BASE) return "not-needed";

  const address = `${env.API_BASE.replace(/\/+$/, "")}/health`;
  const until = now() + LIMIT_MS;
  log(`Waiting for ${address} to run ${commit.slice(0, 7)}, so the site does not go live first.`);

  let before;
  while (now() < until) {
    const running = await runningCommit(fetch, address);
    if (running === commit) {
      log("The API runs this commit. Publishing the site.");
      return "matched";
    }
    // The API answers but cannot name its commit, and never will: waiting tells nothing more.
    if (running === null) {
      log("The API does not know which commit it runs. Publishing the site without waiting.");
      return "unknown";
    }
    // Two releases close together: the instance pulls the branch, so the API can go straight to the
    // second one and never name this commit. It has moved, so there is nothing left to wait for.
    if (running && before && running !== before) {
      log(`The API moved to ${running.slice(0, 7)}, a later release. Publishing the site.`);
      return "passed";
    }
    before ??= running;
    await sleep(POLL_MS);
  }

  log(
    "The API did not reach this commit in time. Publishing the site anyway: check the Deploy run."
  );
  return "timed-out";
}

/** The commit `/health` names; `null` when it says it does not know, `undefined` for no answer. */
async function runningCommit(fetch, address) {
  try {
    const response = await fetch(address, { signal: AbortSignal.timeout(5000) });
    return response.ok ? (await response.json()).commit : undefined;
  } catch {
    // Restarting, or not reachable for a moment.
    return undefined;
  }
}

if (import.meta.url === pathToFileURL(process.argv[1] ?? "").href) {
  await waitForApi({
    env: {
      VERCEL_ENV: process.env.VERCEL_ENV,
      VERCEL_GIT_COMMIT_SHA: process.env.VERCEL_GIT_COMMIT_SHA,
      API_BASE: process.env.API_BASE,
    },
  });
}
