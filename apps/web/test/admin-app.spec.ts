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
