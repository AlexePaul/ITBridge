import { readFileSync } from "node:fs";
import { describe, expect, it } from "vitest";
import { APP_VIEWPORT, withAppViewport } from "#shared/app-viewport";

const read = (path: string) => readFileSync(new URL(`../${path}`, import.meta.url), "utf8");

/** None of this shows on a computer: only a phone zooms, and only an iPhone has the white line. */
describe("the app on a phone", () => {
  it("does not zoom, and reaches the edges so that the safe areas are known", () => {
    expect(APP_VIEWPORT).toContain("maximum-scale=1");
    expect(APP_VIEWPORT).toContain("viewport-fit=cover");
  });

  it("replaces the viewport the server would have sent", () => {
    expect(
      withAppViewport(
        '<meta charset="utf-8"><meta name="viewport" content="width=device-width, initial-scale=1"><title>x</title>'
      )
    ).toBe(
      `<meta charset="utf-8"><meta name="viewport" content="${APP_VIEWPORT}"><title>x</title>`
    );
  });

  it("is asked for by the app's pages and by no public one", () => {
    expect(read("app/layouts/dashboard.vue")).toContain("useAppViewport()");
    expect(read("app/pages/auth/login.vue")).toContain("useAppViewport()");
    expect(read("app/layouts/default.vue")).not.toContain("useAppViewport");
  });

  it("keeps the bottom menu above the iPhone's white line", () => {
    expect(read("app/layouts/dashboard.vue")).toContain("pb-[env(safe-area-inset-bottom)]");
  });
});
