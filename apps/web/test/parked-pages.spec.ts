import { existsSync } from "node:fs";
import { fileURLToPath } from "node:url";
import { describe, expect, it } from "vitest";
import { PARKED_PAGES, isParked, isParkedServerRoute } from "../shared/parked-pages";
import { PUBLIC_PAGES } from "../shared/seo";

const pagesDir = fileURLToPath(new URL("../app/pages", import.meta.url));

describe("parked pages", () => {
  it("parks a page and everything under it, and nothing beside it", () => {
    expect(isParked("/proba")).toBe(true);
    expect(isParked("/proba/")).toBe(true);
    expect(isParked("/proba?zi=2026-12-15")).toBe(true);
    expect(isParked("/versiuni/termeni/0.2")).toBe(true);
    expect(isParked("/probabil")).toBe(false);
    expect(isParked("/auth/login")).toBe(false);
    expect(isParked("/contact")).toBe(false);
    expect(isParked("/")).toBe(false);
  });

  it("closes the legal texts' server route with their pages", () => {
    expect(isParkedServerRoute("/api/legal/termeni")).toBe(true);
    expect(isParkedServerRoute("/api/contact")).toBe(false);
  });

  it("keeps every parked page out of the sitemap, llms.txt and the prerender list", () => {
    expect(PUBLIC_PAGES.filter((page) => isParked(page.path))).toEqual([]);
  });

  it("lists only pages that exist, so the list cannot outlive what it parks", () => {
    const missing = PARKED_PAGES.filter(
      (path) => !existsSync(`${pagesDir}${path}.vue`) && !existsSync(`${pagesDir}${path}`)
    );
    expect(missing).toEqual([]);
  });
});
