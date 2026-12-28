import type { StatementImportResult } from "~/types/reconciliation.types";
import { countOf } from "~/composables/useRomanianCount";

/**
 * What an import did, in one line: what recorded itself, and what is left to decide — `waiting`, every
 * line on the page below, those of earlier statements included, or the two figures would not agree.
 */
export const importHeadline = (result: StatementImportResult, waiting: number): string => {
  if (result.credits === 0) return "Extrasul n-are nicio încasare.";
  if (result.imported === 0) return "Nimic nou: extrasul ăsta era deja încărcat.";
  const recorded =
    result.recorded === 1
      ? "O plată s-a înregistrat singură"
      : result.recorded > 1
        ? `${countOf(result.recorded, "plată", "plăți")} s-au înregistrat singure`
        : null;
  const left = waiting === 0 ? "nimic de decis" : `${waiting} de decis`;
  return recorded ? `${recorded}, ${left}.` : `${left.charAt(0).toUpperCase()}${left.slice(1)}.`;
};

/** The lines that need nobody, said once so none of them looks lost. */
export const importNotes = (result: StatementImportResult): string[] => {
  const payments = (count: number) => countOf(count, "plată", "plăți");
  const notes: string[] = [];
  if (result.imported > 0 && result.duplicates > 0) {
    notes.push(`Încărcate deja înainte: ${payments(result.duplicates)}.`);
  }
  if (result.history > 0) {
    notes.push(
      `Puse deoparte, fiindcă sunt dinainte de prima factură din platformă: ${payments(result.history)}.`
    );
  }
  if (result.fromSetAsideAccounts > 0) {
    notes.push(
      `Puse deoparte, din conturile alese de tine: ${payments(result.fromSetAsideAccounts)}.`
    );
  }
  return notes;
};
