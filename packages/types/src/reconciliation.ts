import type { ISODate, ISODateTime } from './common';
import type { PaymentStatus } from './payment';

/**
 * The bank statement against the platform — E16/S8. Mirrors the shapes in
 * `apps/api/src/modules/reconciliation/reconciliation.service.ts`.
 */

/** Waiting for a person, recorded as a payment, or set aside as not a family paying. */
export type StatementLineState = 'waiting' | 'matched' | 'ignored';

/**
 * By the invoice's payment reference in the details — the words its email asked the family to write
 * (sure) — or by the payer's name and the exact sum (a proposal).
 */
export type MatchConfidence = 'account' | 'reference' | 'name';

/** This line only, everything from its account, or older than the first platform invoice. */
export type StatementIgnoredReason = 'line' | 'account' | 'history';

/** Why a statement row was not read. The screen says it in Romanian; the wire carries the code. */
export type StatementRowProblem = 'unreadable_date' | 'no_date' | 'no_amount';

/** `POST /reconciliation/statements`. */
export interface StatementImportResult {
    credits: number;
    imported: number;
    /** Lines an earlier import already brought in. */
    duplicates: number;
    debits: number;
    /** `cell` is the date cell as the file wrote it, when there was one. */
    unreadable: { row: number; problem: StatementRowProblem; cell: string | null }[];
    /** The header cells the reader used, as the file wrote them. */
    columns: {
        date: string;
        amount: string;
        description: string | null;
        counterparty: string | null;
        reference: string | null;
    };
    /** Recorded by themselves: a known account and the sum it owed. */
    recorded: number;
    /** Set aside: older than the first invoice the platform issued. */
    history: number;
    /** Set aside: from an account somebody said is not a family's. */
    fromSetAsideAccounts: number;
    /** The last day the file speaks about. */
    through: ISODate | null;
}

export interface StatementLineSuggestion {
    invoiceId: number;
    confidence: MatchConfidence;
    /** Among what the one press confirms. */
    sure: boolean;
    /** Pays more than is left on the invoice. */
    overpays: boolean;
    /** Overpays only because lines above it, citing the same invoice, already cover what was left. */
    coveredByEarlierLines: boolean;
    /** The office already typed in a transfer of this sum around this day. */
    alreadyTyped: boolean;
    familyName: string;
    monthIssued: string;
    /** What the family was asked to write on the transfer — `Invoice.paymentReference`. */
    paymentReference: string | null;
    outstanding: number;
}

export interface StatementLineView {
    id: number;
    bookedOn: ISODate;
    amount: number;
    description: string;
    counterparty: string | null;
    bankReference: string | null;
    state: StatementLineState;
    /** Recorded at import by itself. */
    automatic: boolean;
    ignoredReason: StatementIgnoredReason | null;
    /** Everything from its account can be set aside: the export said which, and no family pays from it. */
    canSetAccountAside: boolean;
    importedAt: ISODateTime;
    suggestion: StatementLineSuggestion | null;
    payment: { id: number; invoiceId: number; familyName: string; monthIssued: string; status: PaymentStatus } | null;
}

/** `GET /reconciliation/lines`. */
export interface StatementLinesPage {
    counts: Record<StatementLineState, number>;
    /** What the one press would record. */
    sureCount: number;
    /** The last day the statements loaded so far speak about; `null` before the first one. */
    through: ISODate | null;
    lines: StatementLineView[];
}
