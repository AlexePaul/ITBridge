import { describe, expect, it } from "vitest";
import {
  APP_HOST_PAGE_PATTERN,
  hostVerdict,
  isAppPath,
  isAssetPath,
  vercelAppHostRoutes,
} from "#shared/app-host";
import { PUBLIC_PAGES } from "#shared/seo";

/**
 * The app answers on its own host and nowhere else — `shared/app-host.ts`.
 *
 * Three readers apply the rule (Nitro, the router, Vercel's routes) and the third is a pattern, not
 * the function, because Vercel takes a pattern. A page the pattern sends away while the function
 * serves it is an app that redirects to itself for ever, on Vercel only.
 */

const APP = "app.itbridgeschool.com";
const SITE = "itbridgeschool.com";

describe("with no app host set", () => {
  it("serves everything from the one host, as locally and in CI", () => {
    for (const path of ["/", "/admin/dashboard", "/auth/login", "/proba"]) {
      expect(hostVerdict("localhost:3001", undefined, path)).toBe("serve");
      expect(hostVerdict("localhost:3001", "", path)).toBe("serve");
    }
    expect(vercelAppHostRoutes(undefined)).toEqual([]);
  });
});

describe("on the public site", () => {
  it("hides the admin area and its sign-in", () => {
    for (const path of ["/admin", "/admin/dashboard", "/admin/attendance/azi", "/auth/login"]) {
      expect(hostVerdict(SITE, APP, path), path).toBe("hidden");
    }
  });

  it("serves every public page", () => {
    for (const page of PUBLIC_PAGES) expect(hostVerdict(SITE, APP, page.path)).toBe("serve");
  });

  it("does not mistake a page that merely starts the same for the admin area", () => {
    expect(hostVerdict(SITE, APP, "/administrare")).toBe("serve");
  });
});

describe("on the app's host", () => {
  it("serves the app, its sign-in and the files a page is drawn from", () => {
    for (const path of [
      "/admin/dashboard",
      "/auth/login",
      "/_nuxt/entry.js",
      "/sw.js",
      "/admin.webmanifest",
      "/android-chrome-192x192.png",
      "/api/_nuxt_icon/lucide.json",
    ]) {
      expect(hostVerdict(APP, APP, path), path).toBe("serve");
    }
  });

  it("sends every other page to the dashboard, the bare address first", () => {
    for (const path of ["/", "/proba", "/user/dashboard", "/auth/register", "/cursuri/scratch"]) {
      expect(hostVerdict(APP, APP, path), path).toBe("to-app");
    }
  });

  it("matches the host whatever its case", () => {
    expect(hostVerdict("App.ITBridgeSchool.com", APP, "/")).toBe("to-app");
  });
});

describe("the Vercel route", () => {
  const pattern = new RegExp(APP_HOST_PAGE_PATTERN);
  const paths = [
    "/",
    "/proba",
    "/contact",
    "/cursuri/scratch",
    "/user/dashboard",
    "/auth/register",
    "/admin",
    "/admin/dashboard",
    "/admin/invoices/emitere",
    "/auth/login",
    "/_nuxt/entry.js",
    "/_fonts/a.woff2",
    "/api/contact",
    "/sw.js",
    "/admin.webmanifest",
    "/favicon.ico",
    ...PUBLIC_PAGES.map((page) => page.path),
  ];

  it("redirects exactly the pages the rule sends to the app", () => {
    for (const path of paths) {
      const sentAway = !isAppPath(path) && !isAssetPath(path);
      expect(pattern.test(path), path).toBe(sentAway);
    }
  });

  it("is bound to the app's host and lands on the dashboard", () => {
    expect(vercelAppHostRoutes(APP)).toEqual([
      {
        src: APP_HOST_PAGE_PATTERN,
        has: [{ type: "host", value: APP }],
        status: 307,
        headers: { Location: "/admin/dashboard" },
      },
    ]);
  });
});
