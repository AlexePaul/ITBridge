/**
 * Whether the app on screen is older than the one published.
 *
 * The installed app is rarely closed: a phone brings back the page it had days ago, with that
 * day's code, and after a release that code asks the API for what it no longer has. Nuxt looks for
 * a new build once an hour on a timer, which a phone suspends together with the app, so the
 * question is asked again whenever the app comes back to the screen.
 */
const CHECK_EVERY_MS = 60_000;

export function createVersionWatch(
  current: string,
  readLatest: () => Promise<string | undefined>,
  now: () => number = Date.now
) {
  let outdated = false;
  let checkedAt = -Infinity;

  return {
    isOutdated: () => outdated,
    async check() {
      if (outdated || now() - checkedAt < CHECK_EVERY_MS) return;
      checkedAt = now();
      try {
        const latest = await readLatest();
        if (latest && latest !== current) outdated = true;
      } catch {
        // No connection says nothing about the version; the next return to the app asks again.
      }
    },
  };
}
