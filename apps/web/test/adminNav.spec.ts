import { existsSync } from "node:fs";
import { describe, expect, it } from "vitest";
import {
  activeTabOf,
  ADMIN_SECTIONS,
  ADVANCED_LINKS,
  MORE_LINKS,
  sectionOf,
} from "~/composables/useAdminNav";

const all = [
  ...ADMIN_SECTIONS.flatMap((section) => [section.to, ...section.tabs.map((tab) => tab.to)]),
  ...MORE_LINKS.map((link) => link.to),
  ...ADVANCED_LINKS.flatMap((group) => group.links.map((link) => link.to)),
];

describe("the admin menu", () => {
  it("is five entries: a new screen goes into a tab or onto „Mai multe”", () => {
    expect(ADMIN_SECTIONS).toHaveLength(5);
  });

  it("leads only to screens that exist", () => {
    for (const to of new Set(all)) {
      const page = [`${to}.vue`, `${to}/index.vue`].some((path) =>
        existsSync(new URL(`../app/pages${path}`, import.meta.url))
      );
      expect(page, to).toBe(true);
    }
  });

  it("keeps the section lit on the pages under it, and „Mai multe” on the rest", () => {
    expect(sectionOf("/admin/groups/7").key).toBe("grupe");
    expect(sectionOf("/admin/attendance/azi").key).toBe("azi");
    expect(sectionOf("/admin/invoices/2026-11").key).toBe("facturi");
    expect(sectionOf("/admin/children/3/edit").key).toBe("parinti");
    expect(sectionOf("/admin/reduceri").key).toBe("mai-multe");
  });

  it("does not take a longer name for the same address", () => {
    expect(sectionOf("/admin/groups-old").key).toBe("mai-multe");
  });

  it("lights the tab of the page under it", () => {
    expect(activeTabOf(sectionOf("/admin/children/3/edit"), "/admin/children/3/edit")).toBe(
      "/admin/children"
    );
  });
});
