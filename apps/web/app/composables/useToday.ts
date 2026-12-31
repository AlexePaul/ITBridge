import { countOf } from "~/composables/useRomanianCount";
import { formatDateKey, formatLei, formatMonth } from "~/composables/useAdminFormat";
import { notDeliveredNote, notDeliveredTotal } from "~/composables/useOutboxHealth";
import { weekdayNameOf } from "~/composables/useUtils";
import type { AutoInvoicingStatus } from "~/types/invoice.types";
import type { Overview } from "~/types/overview.types";

/**
 * What „Azi" asks somebody to do. Pure, so the judgement — what is worth a row, and what it says —
 * is tested without mounting the page.
 */

/** A class nobody took the register for. */
export interface MissingRegister {
  sessionId: number;
  groupName: string;
  date: string;
  startTime: string;
}

export interface TodoRow {
  key: string;
  icon: string;
  title: string;
  note?: string;
  to: string;
}

/** The register of one class, opened directly. */
export const registerLink = (sessionId: number, date: string): string =>
  `/admin/attendance/azi?zi=${date}&ora=${sessionId}`;

/** Oldest first, each class once: the last week's list and the ones the invoices wait for overlap. */
export function missingRegisters(...lists: MissingRegister[][]): MissingRegister[] {
  const byId = new Map(lists.flat().map((row) => [row.sessionId, row]));
  return [...byId.values()].sort((a, b) =>
    `${a.date}T${a.startTime}`.localeCompare(`${b.date}T${b.startTime}`)
  );
}

/** „vineri, 18 dec. 2026, 16:00" */
export const classMoment = (date: string, startTime: string): string =>
  `${weekdayNameOf(date).toLowerCase()}, ${formatDateKey(date)}, ${startTime.slice(0, 5)}`;

function invoicesRow(auto: AutoInvoicingStatus): TodoRow | null {
  const month = formatMonth(auto.month);
  const sum = `${countOf(auto.families, "familie", "familii")}, ${formatLei(auto.total)}`;
  const to = `/admin/invoices/emitere?luna=${auto.month}`;
  const row = (title: string, note: string): TodoRow => ({
    key: "invoices",
    icon: "i-lucide-receipt",
    title,
    note,
    to,
  });
  if (auto.state === "teaching") return null;
  // The registers themselves are listed above it; this row says what waits behind them.
  if (auto.state === "held")
    return row(
      `Facturile pe ${month} așteaptă prezențele`,
      countOf(auto.unmarked.length, "oră fără prezență", "ore fără prezență")
    );
  if (!auto.enabled) return row(`Facturile pe ${month} se pot emite`, sum);
  if (auto.state === "announced" && auto.issuesOn)
    return row(`Facturile pe ${month} pleacă pe ${formatDateKey(auto.issuesOn)}`, sum);
  return null;
}

/** Whether a class of today has begun, on the school's clock whatever the device's. */
export const classHasStarted = (startTime: string, now: Date = new Date()): boolean =>
  startTime.slice(0, 5) <=
  new Intl.DateTimeFormat("en-GB", {
    timeZone: "Europe/Bucharest",
    hour: "2-digit",
    minute: "2-digit",
  }).format(now);

/** Only what waits for somebody: a zero is good news and takes no room. */
export function todoRows(
  overview: Overview,
  extra: {
    automation: AutoInvoicingStatus | null;
    openErrors: number;
    absencesToPlace: number;
    clientsToAdd: number;
  }
): TodoRow[] {
  const rows: (TodoRow | null)[] = [
    extra.automation ? invoicesRow(extra.automation) : null,
    extra.clientsToAdd > 0
      ? {
          key: "smartbill-clients",
          icon: "i-lucide-user-plus",
          title: `${countOf(extra.clientsToAdd, "părinte", "părinți")} fără client în SmartBill`,
          note: "factura lor așteaptă până atunci",
          to: "/admin/invoices",
        }
      : null,
    extra.absencesToPlace > 0
      ? {
          key: "absences",
          icon: "i-lucide-user-x",
          title: countOf(extra.absencesToPlace, "copil de mutat", "copii de mutat"),
          note: "au anunțat că lipsesc",
          to: "/admin/absente",
        }
      : null,
    overview.statement.statementNeeded
      ? {
          key: "statement",
          icon: "i-lucide-upload",
          title: "Încarcă extrasul din George",
          note: "ca să se vadă cine a plătit; până atunci nu primește nimeni reminder",
          to: "/admin/reconciliere",
        }
      : null,
    overview.statement.waiting > 0
      ? {
          key: "statement-lines",
          icon: "i-lucide-landmark",
          title: `${countOf(overview.statement.waiting, "plată", "plăți")} din extras de decis`,
          to: "/admin/reconciliere",
        }
      : null,
    overview.arrears.families > 0
      ? {
          key: "arrears",
          icon: "i-lucide-wallet",
          title: `${formatLei(overview.arrears.outstanding)} de încasat`,
          note:
            `de la ${countOf(overview.arrears.families, "familie", "familii")}` +
            (overview.arrears.over60 > 0 ? `, ${overview.arrears.over60} de sunat` : ""),
          to: "/admin/restante",
        }
      : null,
    overview.leads.toCall > 0
      ? {
          key: "leads",
          icon: "i-lucide-inbox",
          title: countOf(overview.leads.toCall, "cerere de urmărit", "cereri de urmărit"),
          note:
            overview.leads.undecided > 0
              ? `${countOf(overview.leads.undecided, "probă", "probe")} fără decizie`
              : undefined,
          to: "/admin/leads",
        }
      : null,
    overview.projectsAwaitingSend > 0
      ? {
          key: "projects",
          icon: "i-lucide-sparkles",
          title: countOf(
            overview.projectsAwaitingSend,
            "proiect de trimis părinților",
            "proiecte de trimis părinților"
          ),
          to: "/admin/proiecte",
        }
      : null,
    overview.enrollmentsWithoutContract > 0
      ? {
          key: "contracts",
          icon: "i-lucide-file-signature",
          title: countOf(
            overview.enrollmentsWithoutContract,
            "contract nesemnat",
            "contracte nesemnate"
          ),
          to: "/admin/contracte",
        }
      : null,
    notDeliveredTotal(overview.messagesNotDelivered) > 0
      ? {
          key: "messages",
          icon: "i-lucide-mail-warning",
          title: countOf(
            notDeliveredTotal(overview.messagesNotDelivered),
            "email care n-a ajuns",
            "emailuri care n-au ajuns"
          ),
          note: notDeliveredNote(overview.messagesNotDelivered),
          to: "/admin/livrari",
        }
      : null,
    extra.openErrors > 0
      ? {
          key: "errors",
          icon: "i-lucide-bug",
          title: countOf(extra.openErrors, "eroare a platformei", "erori ale platformei"),
          to: "/admin/erori",
        }
      : null,
  ];
  return rows.filter((row): row is TodoRow => row !== null);
}
