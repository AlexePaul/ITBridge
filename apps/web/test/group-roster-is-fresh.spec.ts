import { readFileSync } from "node:fs";
import { describe, expect, it } from "vitest";

/**
 * The group page reads its children on every visit.
 *
 * It used to read them only when the store was empty, while the seat count came fresh from the
 * server. A child enrolled from another screen was then listed under „Copii fără grupă", with an
 * „Adaugă" the server refused, and counted above as „1 probă programată".
 */
const PAGE = readFileSync(
  new URL("../app/pages/admin/groups/[groupId]/children.vue", import.meta.url),
  "utf8"
);

describe("the group page's roster", () => {
  it("is fetched whatever the store already holds", () => {
    const mounted = PAGE.slice(PAGE.indexOf("onMounted("));

    expect(mounted).toMatch(/await Promise\.all\(\[[^\]]*childrenApi\.fetchChildren\(\)/);
    expect(PAGE).not.toMatch(/childrenStore\.children\.length === 0/);
  });

  it("is read again when the child turns out to be enrolled already", () => {
    const refusal = PAGE.slice(PAGE.indexOf('=== "CHILD_ALREADY_ENROLLED"'));

    expect(refusal.slice(0, refusal.indexOf("return;"))).toContain("childrenApi.fetchChildren()");
  });

  it("does not call the gap between two counts a trial", () => {
    expect(PAGE).not.toMatch(/occupancy\.taken - childrenInGroup\.length/);
  });
});

describe("the forms filled from a list", () => {
  it("read the list on every visit, so an old copy is never saved back", () => {
    for (const form of [
      "../app/pages/admin/groups/[groupId]/edit.vue",
      "../app/pages/admin/locations/[locationId]/edit.vue",
    ]) {
      const source = readFileSync(new URL(form, import.meta.url), "utf8");
      expect(source).not.toMatch(/(groups|rooms|locations)\.length === 0/);
    }
  });
});
