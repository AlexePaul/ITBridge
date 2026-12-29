import { todayKey } from "~/composables/useAttendanceCalendar";
import { MIN_PASSWORD_LENGTH } from "~/composables/useAuthForms";
import type { User } from "~/types/user.types";

/**
 * Who teaches: the names on groups and classes, and the lists that pick somebody. An account of any
 * role can teach — the admin does too.
 */

export const isAdmin = (role: string | undefined): boolean => role === "ADMIN";

/** Both roles work in every screen; only the accounts are the admin's. */
export const isStaff = (role: string | undefined): boolean => isAdmin(role) || role === "TEACHER";

type Named = Pick<User, "name" | "username">;

export const accountName = (user: Named): string => user.name || user.username;

/** Who takes a class: the substitute for that day, else the group's teacher. */
export const teacherOf = <T extends Named>(session: {
  substitute?: T | null;
  group: { teacher?: T | null };
}): T | null => session.substitute ?? session.group.teacher ?? null;

/**
 * „Ana”, or „Ana, în loc de Paul” when somebody else is about to take it; empty with nobody assigned.
 * A class already past is only its teacher: the group may have changed hands since.
 */
export const teacherLine = (
  session: { date: string; substitute?: Named | null; group: { teacher?: Named | null } },
  today = todayKey()
): string => {
  const teacher = teacherOf(session);
  if (!teacher) return "";
  const usual = session.group.teacher;
  return session.substitute && usual && session.date >= today
    ? `${accountName(teacher)}, în loc de ${accountName(usual)}`
    : accountName(teacher);
};

/** A `USelect` cannot hold an empty value, so „nobody” travels as this. */
export const NOBODY = "nobody" as const;

export const teacherItems = (people: readonly User[], nobody?: string) => [
  ...(nobody ? [{ value: NOBODY, label: nobody }] : []),
  ...people.map((person) => ({ value: person.id, label: accountName(person) })),
];

export type AccountField = "name" | "username" | "password";

/** What is wrong with an account form, under its own field. Editing asks for a password only if one is typed. */
export function accountProblems(
  form: { name: string; username: string; password: string },
  editing: boolean
): Partial<Record<AccountField, string>> {
  const problems: Partial<Record<AccountField, string>> = {};
  const name = form.name.trim();
  if (!name) problems.name = "Scrie numele.";
  else if (name.length > 60) problems.name = "Numele poate avea cel mult 60 de caractere.";
  const username = form.username.trim();
  if (!username) problems.username = "Scrie numele de utilizator.";
  else if (/\s/.test(username)) problems.username = "Numele de utilizator nu poate avea spații.";
  else if (username.length > 30)
    problems.username = "Numele de utilizator poate avea cel mult 30 de caractere.";
  if ((!editing || form.password) && form.password.length < MIN_PASSWORD_LENGTH)
    problems.password = `Alege cel puțin ${MIN_PASSWORD_LENGTH} caractere.`;
  return problems;
}
