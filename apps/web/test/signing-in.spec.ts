import { beforeEach, describe, expect, it, vi } from "vitest";
import { createPinia, setActivePinia } from "pinia";
import { safeReturnPath } from "~/composables/useReturnPath";
import { looksLikeEmail, looksLikePhone } from "~/composables/useUtils";

/**
 * The way into the app from a link that interrupted nothing: a tapped notification, on a phone whose
 * session ended.
 */
describe("where the login form sends someone back to", () => {
  it("is the page it interrupted, when that is a page of this site", () => {
    expect(safeReturnPath("/admin/attendance/azi?ora=12")).toBe("/admin/attendance/azi?ora=12");
    expect(safeReturnPath("/admin/invoices")).toBe("/admin/invoices");
  });

  it("is nowhere a link to our login form could point somebody after they type their password", () => {
    expect(safeReturnPath("https://exemplu.ro/parola")).toBeNull();
    expect(safeReturnPath("//exemplu.ro/parola")).toBeNull();
    expect(safeReturnPath("/\\exemplu.ro")).toBeNull();
    expect(safeReturnPath("javascript:alert(1)")).toBeNull();
  });

  it("is not the login form itself, nor anything that is not a single path", () => {
    expect(safeReturnPath("/auth/login")).toBeNull();
    expect(safeReturnPath(undefined)).toBeNull();
    expect(safeReturnPath(["/user/dashboard", "/admin"])).toBe("/user/dashboard");
  });
});

describe("the gate in front of the app", () => {
  beforeEach(() => {
    setActivePinia(createPinia());
    (globalThis.navigateTo as ReturnType<typeof vi.fn>).mockClear();
  });

  const visitSignedOut = async (path: string) => {
    const [middleware, plugin] = await Promise.all([
      import("~/middleware/01.auth.global"),
      import("~/plugins/01.auth.client"),
    ]);
    plugin.authInitialized.value = true;
    const to = { path, fullPath: path };
    return (middleware.default as (to: unknown, from: unknown) => unknown)(to, { path: "/" });
  };

  it("sends a visitor with no session from a tapped notification to the login form, and remembers it", async () => {
    await visitSignedOut("/admin/attendance/azi?ora=12");

    expect(globalThis.navigateTo).toHaveBeenCalledWith({
      path: "/auth/login",
      query: { inapoi: "/admin/attendance/azi?ora=12" },
    });
  });

  it("still leaves the public site alone", async () => {
    await visitSignedOut("/proba");

    expect(globalThis.navigateTo).not.toHaveBeenCalled();
  });
});

describe("the booking form's own check of a contact", () => {
  it("catches the typo and nothing the server would take", () => {
    expect(looksLikeEmail("nu-e-email-valid")).toBe(false);
    expect(looksLikeEmail("ioana@exemplu")).toBe(false);
    expect(looksLikeEmail(" ioana@exemplu.ro ")).toBe(true);

    expect(looksLikePhone("12")).toBe(false);
    expect(looksLikePhone("07xx xxx xxx")).toBe(false);
    expect(looksLikePhone("0712 345 678")).toBe(true);
    expect(looksLikePhone("021 123 4567")).toBe(true);
    expect(looksLikePhone("+44 20 7946 0958")).toBe(true);
  });
});
