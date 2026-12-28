import { describe, expect, it } from "vitest";
import { importHeadline, importNotes } from "~/composables/useStatementSummary";
import type { StatementImportResult } from "~/types/reconciliation.types";

const result = (overrides: Partial<StatementImportResult>): StatementImportResult => ({
  credits: 31,
  imported: 31,
  duplicates: 0,
  debits: 0,
  unreadable: [],
  columns: { date: "", amount: "", description: null, counterparty: null, reference: null },
  recorded: 0,
  history: 0,
  fromSetAsideAccounts: 0,
  through: null,
  ...overrides,
});

describe("what an import says it did", () => {
  it("counts what recorded itself and what is left", () => {
    expect(importHeadline(result({ recorded: 28, history: 1 }), 2)).toBe(
      "28 de plăți s-au înregistrat singure, 2 de decis."
    );
    expect(importHeadline(result({ imported: 1, recorded: 1 }), 0)).toBe(
      "O plată s-a înregistrat singură, nimic de decis."
    );
    expect(importHeadline(result({}), 31)).toBe("31 de decis.");
  });

  it("tells an empty file from one already loaded", () => {
    expect(importHeadline(result({ credits: 0, imported: 0 }), 0)).toContain("nicio încasare");
    expect(importHeadline(result({ imported: 0, duplicates: 31 }), 4)).toContain("deja încărcat");
  });

  it("names the lines that need nobody", () => {
    expect(
      importNotes(result({ duplicates: 1, history: 2, fromSetAsideAccounts: 1 }))
    ).toHaveLength(3);
    expect(importNotes(result({}))).toEqual([]);
  });
});
