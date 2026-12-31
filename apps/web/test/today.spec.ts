import { describe, expect, it } from "vitest";
import { automationWords } from "~/composables/useAutoInvoicing";
import { classEnd } from "~/composables/useClassSessionSchedule";
import { NO_GROUP, ageWarning, childSchema, emptyChild } from "~/composables/useChildSignup";
import { keyBytes, pushStateFor } from "~/composables/useOfficePush";
import {
  classHasStarted,
  classMoment,
  missingRegisters,
  registerLink,
  todoRows,
} from "~/composables/useToday";
import type { AutoInvoicingStatus } from "~/types/invoice.types";
import type { Overview } from "~/types/overview.types";

const quiet = {
  arrears: { families: 0, outstanding: 0, over60: 0 },
  statement: { waiting: 0, statementNeeded: false },
  projectsAwaitingSend: 0,
  pendingApprovals: 0,
  messagesNotDelivered: { failed: 0, undeliverable: 0, stuck: 0, stuckAfterMinutes: 15 },
  enrollmentsWithoutContract: 0,
  leads: { toCall: 0, undecided: 0 },
} as unknown as Overview;

const auto = (over: Partial<AutoInvoicingStatus> = {}): AutoInvoicingStatus => ({
  enabled: true,
  smartBillMode: "draft",
  month: "2026-11",
  state: "teaching",
  issuesOn: "2026-12-08",
  families: 3,
  total: 1050,
  unmarked: [],
  ...over,
});

describe("whether a class of today has begun", () => {
  it("is read on the school's clock, not the device's", () => {
    const at = new Date("2026-12-28T14:05:00Z"); // 16:05 in Bucharest
    expect(classHasStarted("16:00:00", at)).toBe(true);
    expect(classHasStarted("16:30:00", at)).toBe(false);
  });
});

describe("what „Azi” asks for", () => {
  const nothing = { automation: auto(), openErrors: 0, absencesToPlace: 0, clientsToAdd: 0 };

  it("is nothing on a quiet day", () => {
    expect(todoRows(quiet, nothing)).toEqual([]);
  });

  it("puts the money first and leaves the platform's own trouble last", () => {
    const busy = { ...quiet, arrears: { families: 2, outstanding: 700, over60: 1 } } as Overview;
    const rows = todoRows(busy, {
      automation: auto({ enabled: false, state: "ready" }),
      openErrors: 1,
      absencesToPlace: 2,
      clientsToAdd: 0,
    });
    expect(rows.map((row) => row.key)).toEqual(["invoices", "absences", "arrears", "errors"]);
    expect(rows[2]!.note).toBe("de la 2 familii, 1 de sunat");
  });

  it("asks for the bank statement before it asks for the money", () => {
    const due = {
      ...quiet,
      arrears: { families: 2, outstanding: 700, over60: 0 },
      statement: { waiting: 3, statementNeeded: true },
    } as Overview;
    const rows = todoRows(due, nothing);
    expect(rows.map((row) => row.key)).toEqual(["statement", "statement-lines", "arrears"]);
    expect(rows[1]!.title).toBe("3 plăți din extras de decis");
  });

  it("says nothing of invoices that leave by themselves until the day is set", () => {
    expect(todoRows(quiet, { ...nothing, automation: auto({ state: "ready" }) })).toEqual([]);
    const [row] = todoRows(quiet, { ...nothing, automation: auto({ state: "announced" }) });
    expect(row!.title).toContain("pleacă pe");
    expect(row!.to).toBe("/admin/invoices/emitere?luna=2026-11");
  });
});

describe("registers not taken", () => {
  const row = (sessionId: number, date: string, startTime = "16:00:00") => ({
    sessionId,
    groupName: "Scratch",
    date,
    startTime,
  });

  it("are listed once each, oldest first", () => {
    const list = missingRegisters(
      [row(2, "2026-12-18"), row(3, "2026-12-18", "10:00:00")],
      [row(1, "2026-12-11"), row(2, "2026-12-18")]
    );
    expect(list.map((entry) => entry.sessionId)).toEqual([1, 3, 2]);
  });

  it("open on the class itself", () => {
    expect(registerLink(7, "2026-12-18")).toBe("/admin/attendance/azi?zi=2026-12-18&ora=7");
    expect(classMoment("2026-12-18", "16:00:00")).toMatch(/^vineri, .*16:00$/);
  });
});

describe("the automatic invoices, in words", () => {
  it("offers the button only when nobody else will press it", () => {
    expect(automationWords(auto({ enabled: false, state: "ready" })).issue).toBe(true);
    for (const state of ["teaching", "held", "ready", "announced"] as const)
      expect(automationWords(auto({ state })).issue, state).toBe(false);
  });

  it("does not promise a day while the automation is off", () => {
    expect(automationWords(auto({ enabled: false })).note).not.toContain("Pleacă");
    expect(automationWords(auto()).note).toContain("Pleacă cel mai devreme");
  });
});

describe("phone notifications", () => {
  const browser = {
    supported: true,
    ios: false,
    standalone: false,
    permission: "granted" as NotificationPermission,
    subscribed: true,
  };
  it("asks an iPhone to install the app first", () => {
    expect(pushStateFor({ ...browser, ios: true })).toBe("install");
    expect(pushStateFor({ ...browser, ios: true, standalone: true })).toBe("on");
  });
  it("is on only with both the permission and the subscription", () => {
    expect(pushStateFor(browser)).toBe("on");
    expect(pushStateFor({ ...browser, subscribed: false })).toBe("off");
    expect(pushStateFor({ ...browser, permission: "denied" })).toBe("denied");
    expect(pushStateFor({ ...browser, supported: false })).toBe("unsupported");
  });
  it("reads the server's key as bytes", () => {
    expect([...keyBytes("-_8")]).toEqual([251, 255]);
  });
});

describe("a new child", () => {
  it("needs a name and a birth date, and may wait for a group", () => {
    expect(childSchema.safeParse(emptyChild("Marin")).success).toBe(false);
    const child = { ...emptyChild("Marin"), firstName: "Ana", birthDate: "2016-05-04" };
    expect(child.groupId).toBe(NO_GROUP);
    expect(childSchema.safeParse(child).success).toBe(true);
    expect(childSchema.safeParse({ ...child, birthDate: "2999-01-01" }).success).toBe(false);
  });

  it("is warned about before the button, not after it", () => {
    const small = { minAge: 1, maxAge: 2 };
    expect(ageWarning({ birthDate: "2010-01-01" }, small)).toContain("1–2 ani");
    expect(ageWarning({ birthDate: "2010-01-01" }, undefined)).toBeNull();
  });
});

it("ends a class ninety minutes after it starts", () => {
  expect(classEnd("16:00")).toBe("17:30");
  expect(classEnd("23:30")).toBe("23:59");
});
