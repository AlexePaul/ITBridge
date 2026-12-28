/*
 * The service worker of the installed admin app. Registered from `layouts/dashboard.vue` with the
 * scope `/admin/`, so it never controls a public page: a visitor of the site gets no worker, no
 * cache and nothing to update.
 *
 * It does two things, both for a phone on the classroom's connection:
 *
 *  - Build assets (`/_nuxt/`, `/_fonts/`) are answered from the cache once fetched. Their names
 *    carry a content hash, so a cached copy is never stale.
 *  - The app shell is asked from the network first and kept. With no answer within a few seconds,
 *    or no network at all, the kept shell is served, so the app opens instead of the browser's
 *    offline page. `/admin/**` is `ssr: false`: every admin address gets the same shell and the
 *    router reads the address in the browser, which is why one kept copy serves them all.
 *
 * Nothing else is touched. The API is another origin and is never cached here: what the office
 * reads is a family's data, and a stale copy of it is worse than an error.
 *
 * Network-first for the shell is also the whole update story: a deploy reaches an installed app
 * the next time it is opened online, with nothing to prompt and no worker to swap. A shell from a
 * new build drops the assets of the old one.
 */

const SHELL_CACHE = "itbridge-admin-shell";
const ASSET_CACHE = "itbridge-admin-assets";
const SHELL_KEY = "/admin/__shell";
const BUILD_KEY = "/admin/__build";
const SHELL_TIMEOUT_MS = 4000;
const ASSET_RETRY_MS = 300;

self.addEventListener("install", () => {
  self.skipWaiting();
});

self.addEventListener("activate", (event) => {
  event.waitUntil(self.clients.claim());
});

// `builds/` is the exception among the build files: `latest.json` has no hash, it names the version
// now published, and a kept copy would answer that forever with an old one.
const isAsset = (url) =>
  (url.pathname.startsWith("/_nuxt/") && !url.pathname.startsWith("/_nuxt/builds/")) ||
  url.pathname.startsWith("/_fonts/");

const isShell = (request, url) =>
  request.mode === "navigate" && (url.pathname === "/admin" || url.pathname.startsWith("/admin/"));

const buildIdOf = (html) => /buildId:"([^"]+)"/.exec(html)?.[1] ?? null;

/** Keeps the shell; when it belongs to a build other than the kept one, drops the old assets. */
const keepShell = async (response) => {
  const html = await response.clone().text();
  const cache = await caches.open(SHELL_CACHE);
  const buildId = buildIdOf(html);
  if (buildId) {
    const kept = await cache.match(BUILD_KEY);
    if (kept && (await kept.text()) !== buildId) await caches.delete(ASSET_CACHE);
    await cache.put(BUILD_KEY, new Response(buildId));
  }
  await cache.put(SHELL_KEY, response);
};

const isHtml = (response) =>
  response.ok &&
  !response.redirected &&
  (response.headers.get("content-type") || "").includes("text/html");

const shell = async (event) => {
  const cache = await caches.open(SHELL_CACHE);
  const kept = await cache.match(SHELL_KEY);

  const fresh = fetch(event.request).then((response) => {
    if (isHtml(response)) event.waitUntil(keepShell(response.clone()));
    return response;
  });

  if (!kept) return fresh;

  const late = new Promise((resolve) => setTimeout(() => resolve(kept), SHELL_TIMEOUT_MS));
  return Promise.race([fresh.catch(() => kept), late]);
};

/** The whole file or a failure: a connection cut halfway answers 200 and breaks only while read. */
const fetchWhole = async (request) => {
  const response = await fetch(request);
  if (response.ok) await response.clone().arrayBuffer();
  return response;
};

/**
 * A build file, from the cache or from the network.
 *
 * The screen cannot open without it, so nothing optional may stand in its way: a cache that cannot
 * be read or written is skipped, and a request lost on the way is asked for once more. The page's
 * own `import()` never retries, so without the second attempt one dropped request is a screen that
 * does not open.
 */
const asset = async (event) => {
  const { request } = event;
  const cache = await caches.open(ASSET_CACHE).catch(() => null);
  const kept = await cache?.match(request).catch(() => undefined);
  if (kept) return kept;

  const response = await fetchWhole(request).catch(async () => {
    await new Promise((resolve) => setTimeout(resolve, ASSET_RETRY_MS));
    return fetchWhole(request);
  });
  if (cache && response.ok) {
    event.waitUntil(cache.put(request, response.clone()).catch(() => {}));
  }
  return response;
};

self.addEventListener("fetch", (event) => {
  const { request } = event;
  if (request.method !== "GET") return;

  const url = new URL(request.url);
  if (url.origin !== self.location.origin) return;

  if (isShell(request, url)) event.respondWith(shell(event));
  else if (isAsset(url)) event.respondWith(asset(event));
});

/*
 * Notifications for the office. The server sends `{ title, body, url, tag }`; the address is a
 * path of the app, and tapping opens exactly that screen — a register, not the dashboard. The same
 * `tag` replaces the previous notification instead of stacking a second one.
 */
self.addEventListener("push", (event) => {
  let message = {};
  try {
    message = event.data ? event.data.json() : {};
  } catch {
    // Not ours to read; the browser still requires something to be shown for a push.
  }
  event.waitUntil(
    self.registration.showNotification(message.title || "ITBridge", {
      body: message.body || "",
      tag: message.tag,
      renotify: Boolean(message.tag),
      icon: "/android-chrome-192x192.png",
      data: { url: message.url || "/admin/dashboard" },
    })
  );
});

self.addEventListener("notificationclick", (event) => {
  event.notification.close();
  const target = new URL(event.notification.data?.url || "/admin/dashboard", self.location.origin);
  // Only a screen of the app, whatever the payload says.
  const url =
    target.origin === self.location.origin && target.pathname.startsWith("/admin/")
      ? target.href
      : new URL("/admin/dashboard", self.location.origin).href;

  event.waitUntil(
    (async () => {
      const open = await self.clients.matchAll({ type: "window" });
      for (const client of open) {
        try {
          const moved = await client.navigate(url);
          return await (moved || client).focus();
        } catch {
          // That window cannot be steered; try the next one, or open a new one.
        }
      }
      return self.clients.openWindow(url);
    })()
  );
});
