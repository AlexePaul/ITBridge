import { countOf } from "~/composables/useRomanianCount";
import { formatDateKey, formatLei, formatMonth } from "~/composables/useAdminFormat";
import type { AutoInvoicingStatus } from "~/types/invoice.types";

/** The next month to bill, in one sentence, and whether it waits for somebody to press. */
export function automationWords(status: AutoInvoicingStatus): {
  title: string;
  note: string;
  issue: boolean;
} {
  const month = formatMonth(status.month);
  const sum = `${countOf(status.families, "familie", "familii")}, ${formatLei(status.total)}`;
  const leaves = status.issuesOn ? formatDateKey(status.issuesOn) : null;

  switch (status.state) {
    case "teaching":
      return {
        title: `Urmează ${month}`,
        note:
          status.enabled && leaves
            ? `Pleacă cel mai devreme pe ${leaves}. Până acum: ${sum}.`
            : `Până acum: ${sum}.`,
        issue: false,
      };
    case "held":
      return {
        title: `${month} așteaptă ${countOf(status.unmarked.length, "prezență", "prezențe")}`,
        note: `O oră fără prezență nu intră pe factură. Până acum: ${sum}.`,
        issue: false,
      };
    case "announced":
      return {
        title: leaves ? `${month} pleacă pe ${leaves}` : `${month} pleacă mâine`,
        note: `${sum}. Dacă ceva nu e bine, corectezi până atunci.`,
        issue: false,
      };
    default:
      return status.enabled
        ? {
            title: `${month} e gata`,
            note: `${sum}. Primești totalul mâine dimineață, iar facturile pleacă a doua zi.`,
            issue: false,
          }
        : { title: `${month} e gata de emis`, note: sum, issue: true };
  }
}
