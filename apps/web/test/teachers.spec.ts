import { describe, expect, it } from "vitest";
import {
  NOBODY,
  accountName,
  accountProblems,
  isStaff,
  teacherItems,
  teacherLine,
} from "~/composables/useTeachers";
import type { User } from "~/types/user.types";

const person = (id: number, username: string, name: string | null = null) =>
  ({ id, username, name }) as User;
const paul = person(1, "admin", "Paul");
const ana = person(2, "ana");

describe("who teaches", () => {
  it("calls an account by its name, or by its username until it has one", () => {
    expect([paul, ana].map(accountName)).toEqual(["Paul", "ana"]);
  });

  it("names whoever takes the class, and whom they stand in for", () => {
    const line = (session: Omit<Parameters<typeof teacherLine>[0], "date">, date = "2026-03-10") =>
      teacherLine({ date, ...session }, "2026-03-10");
    expect(line({ group: { teacher: paul } })).toBe("Paul");
    expect(line({ substitute: ana, group: { teacher: paul } })).toBe("ana, în loc de Paul");
    // Held: the group may have changed hands since, so only who held it.
    expect(line({ substitute: ana, group: { teacher: paul } }, "2026-03-09")).toBe("ana");
    expect(line({ substitute: ana, group: { teacher: null } })).toBe("ana");
    expect(line({ substitute: null, group: {} })).toBe("");
  });

  it("offers nobody only where the screen has a word for it, never as an empty value", () => {
    expect(teacherItems([paul]).map((item) => item.value)).toEqual([1]);
    expect(teacherItems([paul], "Fără profesor")[0]).toEqual({
      value: NOBODY,
      label: "Fără profesor",
    });
  });

  it("lets both roles in, and nobody else", () => {
    expect(["ADMIN", "TEACHER", "PARENT", undefined].map(isStaff)).toEqual([
      true,
      true,
      false,
      false,
    ]);
  });
});

describe("the account form", () => {
  it("asks for all three on a new account", () => {
    expect(Object.keys(accountProblems({ name: " ", username: "", password: "" }, false))).toEqual([
      "name",
      "username",
      "password",
    ]);
    expect(
      accountProblems({ name: "Ana", username: "ana pop", password: "x".repeat(12) }, false)
    ).toHaveProperty("username");
  });

  it("keeps the password on an edit that types none, and judges one that is typed", () => {
    expect(accountProblems({ name: "Ana", username: "ana", password: "" }, true)).toEqual({});
    expect(
      accountProblems({ name: "Ana", username: "ana", password: "scurt" }, true)
    ).toHaveProperty("password");
  });
});
