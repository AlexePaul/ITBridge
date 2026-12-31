import { readdirSync, readFileSync } from "node:fs";
import { join } from "node:path";
import { createPinia, setActivePinia } from "pinia";
import { beforeEach, describe, expect, it } from "vitest";
import { useFamilyMailStore } from "../app/stores/familyMailStore";
import type { SystemStatus } from "../app/types/system.types";

const mail = (over: Partial<SystemStatus["mail"]>): SystemStatus["mail"] => ({
  sending: true,
  families: true,
  providerConfigured: true,
  from: null,
  officeAddress: "office@example.test",
  ...over,
});

describe("whether a family is emailed", () => {
  beforeEach(() => setActivePinia(createPinia()));

  it("promises nothing until the server has answered", () => {
    const store = useFamilyMailStore();
    expect(store.emailed).toBe(false);
    // Nor does it claim that mail is off, which it does not know either.
    expect(store.off).toBe(false);
  });

  it.each([
    ["mail to everyone", {}, true],
    ["mail to the office alone", { families: false }, false],
    ["mail to everyone, with no key to send it", { providerConfigured: false }, false],
  ])("%s", (_, over, expected) => {
    const store = useFamilyMailStore();
    store.setFrom(mail(over));
    expect(store.emailed).toBe(expected);
    expect(store.off).toBe(!expected);
  });

  /** The sentence that made the office believe a parent had heard (31 December 2026). */
  it("no screen says a family gets an email in a file that never asks", () => {
    const app = join(__dirname, "..", "app");
    const promise =
      /(primesc|primește) (un |confirmarea pe )?email|îi trimitem un email|primește emailul/i;
    const offenders = ["pages/admin", "components/admin"].flatMap((folder) =>
      readdirSync(join(app, folder), { recursive: true, encoding: "utf8" })
        .filter((file) => file.endsWith(".vue"))
        .filter((file) => {
          const source = readFileSync(join(app, folder, file), "utf8");
          return source
            .split("\n")
            .some(
              (line) =>
                promise.test(line) && !/\bnu\b/i.test(line) && !source.includes("familyMail.")
            );
        })
    );
    expect(offenders).toEqual([]);
  });
});
