import { existsSync } from "node:fs";
import { fileURLToPath } from "node:url";
import { describe, expect, it } from "vitest";
import { COURSE_LEVELS } from "../shared/courses";
import { findGuide, GUIDES } from "../shared/guides";
import {
  CONTENT_UPDATED_ISO,
  monthAndYear,
  pageSeo,
  pageUpdated,
  PUBLIC_PAGES,
} from "../shared/seo";
import { articleNode, courseNode, ids, schoolGraph, webPageNode } from "../shared/structured-data";

const site = "https://itbridgeschool.com";

describe("GUIDES", () => {
  it("has exactly one public page per guide, and no page for a guide that does not exist", () => {
    const declared = PUBLIC_PAGES.map((page) => page.path).filter((path) =>
      path.startsWith("/ghid/")
    );
    expect(declared.sort()).toEqual(GUIDES.map((guide) => `/ghid/${guide.slug}`).sort());
  });

  it("has a page file for every guide, so the sitemap never lists a 404", () => {
    const pages = fileURLToPath(new URL("../app/pages/ghid", import.meta.url));
    expect(existsSync(`${pages}/index.vue`)).toBe(true);
    for (const guide of GUIDES) expect(existsSync(`${pages}/${guide.slug}.vue`)).toBe(true);
  });

  it("has unique slugs, each of which findGuide resolves", () => {
    expect(new Set(GUIDES.map((guide) => guide.slug)).size).toBe(GUIDES.length);
    for (const guide of GUIDES) expect(findGuide(guide.slug)).toBe(guide);
  });

  it("is never revised before it was published", () => {
    for (const guide of GUIDES) {
      expect(guide.published).toMatch(/^\d{4}-\d{2}-\d{2}$/);
      expect(pageUpdated(pageSeo(`/ghid/${guide.slug}`)) >= guide.published).toBe(true);
    }
  });
});

describe("pageUpdated", () => {
  it("is the page's own date where it has one, and the school's otherwise", () => {
    expect(pageUpdated(pageSeo("/ghid"))).toBe("2026-12-10");
    expect(pageUpdated(pageSeo("/cursuri"))).toBe(CONTENT_UPDATED_ISO);
    expect(monthAndYear("2026-12-10")).toBe("decembrie 2026");
  });
});

describe("articleNode", () => {
  const seo = pageSeo(`/ghid/${GUIDES[0]!.slug}`);
  const node = articleNode(site, seo, GUIDES[0]!.published);

  it("points at the page it is the main content of, and at the school as author", () => {
    const present = [...schoolGraph(site), webPageNode(site, seo)].map((entry) => entry["@id"]);
    expect(present).toContain((node.mainEntityOfPage as { "@id": string })["@id"]);
    expect(node.author).toEqual({ "@id": ids.organization(site) });
    expect(node.publisher).toEqual({ "@id": ids.organization(site) });
  });

  it("carries the headline without the brand suffix, and both dates", () => {
    expect(node.headline).toBe(seo.title.split(" | ")[0]);
    expect(node.datePublished).toBe(GUIDES[0]!.published);
    expect(node.dateModified).toBe(pageUpdated(seo));
  });
});

describe("online teaching", () => {
  it("is offered for the Bacalaureat level and for nothing else", () => {
    const mode = (slug: string) => {
      const course = COURSE_LEVELS.find((level) => level.slug === slug)!;
      const instance = courseNode(site, course).hasCourseInstance as { courseMode: unknown };
      return instance.courseMode;
    };
    expect(COURSE_LEVELS.filter((level) => level.online).map((level) => level.slug)).toEqual([
      "pregatire-bacalaureat",
    ]);
    expect(mode("pregatire-bacalaureat")).toEqual(["Onsite", "Online"]);
    expect(mode("clasa-3-4")).toBe("Onsite");
  });
});
