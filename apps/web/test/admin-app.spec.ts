import { existsSync, readFileSync } from "node:fs";
import { describe, expect, it } from "vitest";
import { installWayFor, isIos } from "~/composables/useInstallPrompt";

/**
 * The installed admin app: its manifest points at things that exist, and its service worker stays
 * out of the public site.
 *
 * None of this fails loudly. A shortcut to a page that was renamed opens the app on a 404; an icon
 * that was deleted makes the browser quietly stop offering the install; and a worker registered
 * without its scope would control every public page a visitor opens, with a cache nobody asked for.
 */

const read = (path: string) => readFileSync(new URL(`../${path}`, import.meta.url), "utf8");
const exists = (path: string) => existsSync(new URL(`../${path}`, import.meta.url));

const manifest = JSON.parse(read("public/admin.webmanifest")) as {
  id: string;
  start_url: string;
  scope: string;
  display: string;
  icons: { src: string; sizes: string; purpose?: string }[];
  shortcuts: { name: string; url: string }[];
};

const pageFor = (url: string) =>
  [`app/pages${url}.vue`, `app/pages${url}/index.vue`].some((path) => exists(path));

describe("the admin app manifest", () => {
  it("opens on an admin page that exists, as a standalone app", () => {
    expect(manifest.display).toBe("standalone");
    expect(manifest.start_url.startsWith("/admin/")).toBe(true);
    expect(pageFor(manifest.start_url)).toBe(true);
  });

  it("is a different app from the public site's manifest", () => {
    const site = JSON.parse(read("public/site.webmanifest")) as { id: string };
    expect(manifest.id).not.toBe(site.id);
  });

  it("keeps the login page inside its scope", () => {
    // Out of scope, the login would open in a browser sheet over the app, on every expired session.
    expect("/auth/login".startsWith(manifest.scope)).toBe(true);
  });

  it("names icons that are in public/, with the two sizes an install needs and a maskable one", () => {
    for (const icon of manifest.icons) expect(exists(`public${icon.src}`), icon.src).toBe(true);
    const sizes = manifest.icons.map((icon) => icon.sizes);
    expect(sizes).toContain("192x192");
    expect(sizes).toContain("512x512");
    expect(manifest.icons.some((icon) => icon.purpose === "maskable")).toBe(true);
  });

  it("has shortcuts only to admin pages that exist", () => {
    for (const shortcut of manifest.shortcuts) {
      expect(shortcut.url.startsWith("/admin/"), shortcut.name).toBe(true);
      expect(pageFor(shortcut.url), shortcut.url).toBe(true);
    }
  });
});

describe("the service worker", () => {
  const layout = read("app/layouts/dashboard.vue");

  it("is registered from the admin layout only, scoped to /admin/", () => {
    expect(layout).toMatch(/serviceWorker\.register\("\/sw\.js", \{ scope: "\/admin\/" \}\)/);
    for (const other of ["app/layouts/default.vue", "app/layouts/portal.vue", "app/app.vue"]) {
      expect(read(other), other).not.toContain("serviceWorker");
    }
  });

  it("answers only shell navigations and build assets, and only GET", () => {
    const worker = read("public/sw.js");
    expect(worker).toContain('request.method !== "GET"');
    expect(worker).toContain("url.origin !== self.location.origin");
  });
});

describe("a build file the worker answers", () => {
  /** Asks the worker for one build file; `fetches` are the network's answers, in order. */
  const ask = async (fetches: (Response | Error)[], cache: Record<string, unknown>) => {
    const handlers = new Map<string, (event: Record<string, unknown>) => void>();
    const self = {
      location: { origin: "https://app.example" },
      addEventListener: (name: string, handler: (event: Record<string, unknown>) => void) =>
        handlers.set(name, handler),
    };
    const fetcher = () => {
      const next = fetches.shift()!;
      return next instanceof Error ? Promise.reject(next) : Promise.resolve(next);
    };
    new Function("self", "caches", "fetch", read("public/sw.js"))(
      self,
      { open: () => Promise.resolve(cache) },
      fetcher
    );
    let answer: Promise<Response> | undefined;
    handlers.get("fetch")!({
      request: { method: "GET", mode: "cors", url: "https://app.example/_nuxt/abc.js" },
      respondWith: (response: Promise<Response>) => (answer = response),
      waitUntil: () => {},
    });
    return (await answer!).text();
  };
  const empty = { match: () => Promise.resolve(undefined), put: () => Promise.resolve() };

  it("is asked for once more when the first request is lost", async () => {
    expect(await ask([new TypeError("Failed to fetch"), new Response("code")], empty)).toBe("code");
  });

  it("is asked for once more when the connection is cut halfway through it", async () => {
    const cut = new Response(new ReadableStream({ start: (c) => c.error(new TypeError("cut")) }));
    expect(await ask([cut, new Response("code")], empty)).toBe("code");
  });

  it("reaches the page even when it cannot be kept", async () => {
    const full = { ...empty, put: () => Promise.reject(new Error("QuotaExceededError")) };
    expect(await ask([new Response("code")], full)).toBe("code");
  });

  it("fails when the network really is gone", async () => {
    const lost = () => new TypeError("Failed to fetch");
    await expect(ask([lost(), lost()], empty)).rejects.toThrow("Failed to fetch");
  });
});

describe("the install button", () => {
  const base = { standalone: false, installed: false, hasPrompt: false, ios: false };

  it("uses the browser's prompt when there is one", () => {
    expect(installWayFor({ ...base, hasPrompt: true })).toBe("prompt");
  });

  it("explains the two taps on iOS, which has no prompt", () => {
    expect(installWayFor({ ...base, ios: true })).toBe("ios");
  });

  it("is not drawn inside the installed app, after installing, or where nothing can install", () => {
    expect(installWayFor({ ...base, standalone: true, hasPrompt: true })).toBe("none");
    expect(installWayFor({ ...base, installed: true, ios: true })).toBe("none");
    expect(installWayFor(base)).toBe("none");
  });

  it("recognises an iPad that calls itself a Mac", () => {
    expect(isIos("Mozilla/5.0 (iPhone; CPU iPhone OS 18_0 like Mac OS X)", 5)).toBe(true);
    expect(isIos("Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7)", 5)).toBe(true);
    expect(isIos("Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7)", 0)).toBe(false);
    expect(isIos("Mozilla/5.0 (Linux; Android 15; Pixel 9)", 5)).toBe(false);
  });
});

describe("the worker's notifications", () => {
  type Handler = (event: Record<string, unknown>) => void;

  /** The worker itself, run with a stand-in for everything the browser gives it. */
  const start = () => {
    const handlers = new Map<string, Handler>();
    const shown: { title: string; options: { data: { url: string } } }[] = [];
    const opened: string[] = [];
    const self = {
      location: { origin: "https://app.example" },
      addEventListener: (name: string, handler: Handler) => handlers.set(name, handler),
      registration: {
        showNotification: (title: string, options: { data: { url: string } }) =>
          void shown.push({ title, options }),
      },
      clients: {
        matchAll: () => Promise.resolve([]),
        openWindow: (url: string) => void opened.push(url),
      },
    };
    new Function("self", "caches", read("public/sw.js"))(self, {});
    const fire = async (name: string, event: Record<string, unknown>) => {
      let work: unknown;
      handlers.get(name)!({ ...event, waitUntil: (promise: unknown) => (work = promise) });
      await work;
    };
    return { fire, shown, opened };
  };
  const tap = (url: string) => ({ notification: { close: () => {}, data: { url } } });

  it("opens the register the message is about", async () => {
    const worker = start();
    const url = "/admin/attendance/azi?zi=2026-12-18&ora=7";
    await worker.fire("push", { data: { json: () => ({ title: "Scratch", url }) } });
    expect(worker.shown[0]!.options.data.url).toBe(url);
    await worker.fire("notificationclick", tap(url));
    expect(worker.opened).toEqual([`https://app.example${url}`]);
  });

  it("opens nothing outside the app, whatever the message says", async () => {
    const worker = start();
    await worker.fire("notificationclick", tap("https://evil.example/admin/x"));
    await worker.fire("notificationclick", tap("/auth/login"));
    expect(new Set(worker.opened)).toEqual(new Set(["https://app.example/admin/dashboard"]));
  });

  it("shows something even for a message it cannot read", async () => {
    const worker = start();
    await worker.fire("push", {
      data: {
        json: () => {
          throw new Error("not JSON");
        },
      },
    });
    expect(worker.shown[0]!.title).toBe("ITBridge");
  });
});
