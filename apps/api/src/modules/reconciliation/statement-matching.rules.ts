import { nameWords, samePerson } from 'src/common/person-name';
import { ROUNDING_LEI } from 'src/modules/invoice/arrears.rules';
import { isPlatformReference, type PaymentReference } from 'src/modules/invoice/payment-reference';

/**
 * Which invoice a line of the bank statement pays — E16/S8. Pure. Three ways to know, tried in the
 * order they can be trusted:
 *
 *  1. **The account.** Families pay from the same account month after month, so an account that has
 *     paid for one family before pays for it again. With the sum one of its open invoices is short of,
 *     this is the one match recorded with nobody pressing anything (`automatic`).
 *  2. **The reference** the invoice email asks for (`payment-reference.ts`). `ITB 0041`, `ITB0041` and
 *     `itb 41` are the same one; `ITB 410` is not, and neither is a bare `nr. 28`.
 *  3. **The name and the sum**: the mother, the father or the child, named in the line, and an open
 *     invoice of that sum.
 *
 * `sure` is what one press confirms together with the others; the rest is confirmed line by line. The
 * first payment of a family is therefore always somebody's press: no account is known before it.
 *
 * Anything else — a name that fits two families, a sum that fits nothing — is left to a person. A
 * wrong match is money recorded against the wrong family, and a reminder sent to the right one.
 */

export interface OpenInvoice {
    invoiceId: number;
    monthIssued: string;
    /** What is left to pay: the arrears list's figure, never a second subtraction. */
    outstanding: number;
    /** What the family was asked to write on the transfer — `null` while there is nothing to ask for yet. */
    reference: PaymentReference | null;
    family: { parentId: number; firstName: string; lastName: string };
}

export interface PersonName {
    firstName: string;
    lastName: string;
}

export interface KnownFamily {
    parentId: number;
    /** Both parents, and then the children: any of them may be the name on a transfer. */
    parents: PersonName[];
    children: PersonName[];
    /** `YYYY-MM-DD` of the first invoice the platform issued to it; `null` while there is none. */
    firstInvoiceOn: string | null;
}

export interface MatchContext {
    open: OpenInvoice[];
    families: KnownFamily[];
    /** The families each account has paid for. */
    accounts: Map<string, number[]>;
}

export interface StatementLineForMatching {
    bookedOn: string;
    amount: number;
    description: string;
    counterparty: string | null;
    payerIban: string | null;
}

export type MatchConfidence = 'account' | 'reference' | 'name';

export interface MatchSuggestion {
    invoiceId: number;
    confidence: MatchConfidence;
    /** Confirmed with the others in one press. */
    sure: boolean;
    /** The line pays more than is left: the rest goes on the invoice as an advance, which a person may not want. */
    overpays: boolean;
    /**
     * It overpays only because lines above it, on the same invoice, already cover the rest — the same
     * transfer twice, or a family that paid twice. The page said "the amount exceeds what is left"
     * beside "rest 371,87 lei", the rest before those lines, which read as a contradiction (QA of 27
     * September 2026).
     */
    coveredByEarlierLines: boolean;
}

/** Upper case, no diacritics, anything but letters and digits as one space. */
export function normalizeText(text: string): string {
    return text
        .normalize('NFD')
        .replace(/[\u0300-\u036f]/g, '')
        .toUpperCase()
        .replace(/[^A-Z0-9]+/g, ' ')
        .trim();
}

/**
 * Whether the text names this invoice: the reference's marker — the fiscal series, or the words
 * `factura nr.` — then its number with any leading zeros, as whole words.
 */
export function namesInvoice(normalizedText: string, marker: string, number: string): boolean {
    const numeric = Number.parseInt(number, 10);
    if (!Number.isFinite(numeric)) return false;
    const markerPattern = normalizeText(marker).replace(/\s+/g, '\\s*');
    if (!markerPattern) return false;
    return new RegExp(`(^|\\s)${markerPattern}\\s*0*${numeric}(\\s|$)`).test(normalizedText);
}

/**
 * Every line judged, in the order the money arrived, each against what the sure ones before it left.
 *
 * Judged alone, two lines citing the same invoice each fitted, and one press of "confirm the sure
 * matches" recorded both: 700 on an invoice of 350, and in `live` the second collection went to
 * SmartBill too. Together, two payments from one account settle two months, the oldest first, and a
 * second line on the same invoice is an overpayment, which a person decides.
 */
export function suggestMatches<T extends StatementLineForMatching & { id: number }>(lines: T[], context: MatchContext): Map<number, MatchSuggestion | null> {
    const left = new Map(context.open.map((invoice) => [invoice.invoiceId, invoice.outstanding]));
    const judged = new Map<number, MatchSuggestion | null>();
    for (const line of [...lines].sort(byArrival)) {
        const suggestion = suggestMatch(line, context, left);
        judged.set(line.id, suggestion);
        if (suggestion?.sure) left.set(suggestion.invoiceId, Math.max(0, (left.get(suggestion.invoiceId) ?? 0) - line.amount));
    }
    return judged;
}

export function byArrival(a: { id: number; bookedOn: string }, b: { id: number; bookedOn: string }): number {
    return a.bookedOn.localeCompare(b.bookedOn) || a.id - b.id;
}

export function suggestMatch(line: StatementLineForMatching, context: MatchContext, left?: Map<number, number>): MatchSuggestion | null {
    const firstInvoice = new Map(context.families.map((family) => [family.parentId, family.firstInvoiceOn]));
    // Money that came before the platform billed the family pays something the platform never issued.
    const open = context.open
        .filter((invoice) => (firstInvoice.get(invoice.family.parentId) ?? '') <= line.bookedOn)
        .sort((a, b) => a.monthIssued.localeCompare(b.monthIssued) || a.invoiceId - b.invoiceId);
    const rest = (invoice: OpenInvoice) => left?.get(invoice.invoiceId) ?? invoice.outstanding;
    const fits = (invoice: OpenInvoice) => rest(invoice) > 0 && isSameSum(line.amount, rest(invoice));
    const suggestion = (invoice: OpenInvoice, confidence: MatchConfidence, sure: boolean): MatchSuggestion => {
        const overpays = exceeds(line.amount, rest(invoice));
        return {
            invoiceId: invoice.invoiceId,
            confidence,
            sure: sure && !overpays,
            overpays,
            coveredByEarlierLines: overpays && rest(invoice) < invoice.outstanding,
        };
    };

    const text = normalizeText(`${line.counterparty ?? ''} ${line.description}`);
    const cited = open.filter((invoice) => invoice.reference && namesInvoice(text, invoice.reference.marker, invoice.reference.number));
    const owners = line.payerIban ? (context.accounts.get(line.payerIban) ?? []) : [];

    // Rule 1: the account of exactly one family.
    if (owners.length === 1) {
        const [payer] = owners;
        const own = open.filter((invoice) => invoice.family.parentId === payer);
        const ownCited = cited.filter((invoice) => invoice.family.parentId === payer);
        // Its own invoice by number, then the oldest: a parent reuses an old number for months, so a
        // number whose sum does not fit says nothing.
        const exact = ownCited.find(fits) ?? own.find(fits);
        const aboutAnother = cited.length > ownCited.length || namesAnotherChild(line, payer, context.families);
        if (exact) return suggestion(exact, 'account', !aboutAnother);
        const nearest = ownCited[0] ?? own.find((invoice) => rest(invoice) > 0);
        if (nearest) return suggestion(nearest, 'account', false);
    }

    // Rule 2: exactly one open invoice named by the reference the family was asked to write.
    if (cited.length > 1) return null; // one transfer for two invoices: a person splits it
    const [byReference] = cited;
    // `factura nr. 28` is also how a family quotes the fiscal invoice ITB 0028 with the series left
    // out — the reading `payment-reference.ts` calls the likely one. While both are open, the line pays
    // one of two families, and a person decides which (review of 27 September 2026).
    const ambiguous = byReference?.reference && isPlatformReference(byReference.reference) && sharesAFiscalNumber(byReference.reference.number, open);
    if (ambiguous) return null;
    if (byReference && fits(byReference)) return suggestion(byReference, 'reference', owners.length === 0);

    // Rule 3: one family named in the line, with an open invoice of this sum.
    const named = namedFamilies(line, context.families);
    if (named.parentIds.length === 1) {
        const exact = open.find((invoice) => invoice.family.parentId === named.parentIds[0] && fits(invoice));
        if (exact) return suggestion(exact, 'name', named.inFull && owners.length === 0 && !namesAnotherMonth(text, exact.monthIssued));
    }

    // The number alone: part of the sum is still that invoice's money, more than it is a person's call.
    if (byReference) return suggestion(byReference, 'reference', owners.length === 0);
    // A whole name and another sum: whose it is, at least, nobody has to look up.
    const oldest = named.inFull && named.parentIds.length === 1 && open.find((invoice) => invoice.family.parentId === named.parentIds[0] && rest(invoice) > 0);
    return oldest ? suggestion(oldest, 'name', false) : null;
}

/**
 * Whether the line is older than anything the platform billed: the first invoice of the family it is
 * from, or of the whole school when nobody can tell whose it is. Nobody has to decide about those.
 */
export function isHistory(line: StatementLineForMatching, context: MatchContext): boolean {
    const firsts = context.families.flatMap((family) => (family.firstInvoiceOn ? [family.firstInvoiceOn] : [])).sort();
    if (firsts.length === 0 || line.bookedOn < firsts[0]) return true;
    const owners = line.payerIban ? (context.accounts.get(line.payerIban) ?? []) : [];
    const named = namedFamilies(line, context.families);
    const [payer] = owners.length === 1 ? owners : named.inFull && named.parentIds.length === 1 ? named.parentIds : [];
    const first = context.families.find((family) => family.parentId === payer)?.firstInvoiceOn;
    return first != null && line.bookedOn < first;
}

/** Less than a leu apart is the same sum: 262 lei are sent for 262,50. */
export function isSameSum(a: number, b: number): boolean {
    return Math.abs(bani(a) - bani(b)) < bani(ROUNDING_LEI);
}

/** Whether the line pays more than is owed, beyond that rounding. */
export function exceeds(amount: number, owed: number): boolean {
    return bani(amount) > bani(owed) && !(owed > 0 && isSameSum(amount, owed));
}

/**
 * The families the line names: by the whole name of a parent or a child, and only when nobody is
 * named in full, by a last name one family has. A first name alone never counts.
 */
function namedFamilies(line: StatementLineForMatching, families: KnownFamily[]): { parentIds: number[]; inFull: boolean } {
    const words = new Set(nameWords(`${line.counterparty ?? ''} ${line.description}`));
    const inFull = families.filter((family) => [...family.parents, ...family.children].some((person) => isNamed(person, line, words)));
    if (inFull.length > 0) return { parentIds: inFull.map((family) => family.parentId), inFull: true };

    const byLastName = families.filter((family) =>
        family.parents.some((parent) => {
            const last = nameWords(parent.lastName).filter((word) => word.length >= 3);
            return last.length > 0 && last.every((word) => words.has(word));
        }),
    );
    return { parentIds: byLastName.map((family) => family.parentId), inFull: false };
}

function isNamed(person: PersonName, line: StatementLineForMatching, words: Set<string>): boolean {
    if (line.counterparty && samePerson(line.counterparty, `${person.lastName} ${person.firstName}`)) return true;
    const last = nameWords(person.lastName);
    return last.length > 0 && last.every((word) => words.has(word)) && nameWords(person.firstName).some((word) => !last.includes(word) && words.has(word));
}

/** The details name a child of another family: a grandmother paying for a niece, from the account that pays for hers. */
function namesAnotherChild(line: StatementLineForMatching, payer: number, families: KnownFamily[]): boolean {
    const details = { ...line, counterparty: null };
    const words = new Set(nameWords(line.description));
    const ownChild = families.find((family) => family.parentId === payer)?.children.some((child) => isNamed(child, details, words));
    return !ownChild && families.some((family) => family.parentId !== payer && family.children.some((child) => isNamed(child, details, words)));
}

const MONTHS = ['IANUARIE', 'FEBRUARIE', 'MARTIE', 'APRILIE', 'MAI', 'IUNIE', 'IULIE', 'AUGUST', 'SEPTEMBRIE', 'OCTOMBRIE', 'NOIEMBRIE', 'DECEMBRIE'];

/** The details name a month, and it is not the invoice's: „decembrie" on a line that would pay January. */
function namesAnotherMonth(text: string, monthIssued: string): boolean {
    const words = new Set(text.split(' '));
    const named = MONTHS.filter((month) => words.has(month));
    return named.length > 0 && !named.includes(MONTHS[Number(monthIssued.slice(5, 7)) - 1]);
}

/** Whether an open invoice carries a fiscal number with the same value as the platform's `number`. */
function sharesAFiscalNumber(number: string, open: OpenInvoice[]): boolean {
    const value = Number.parseInt(number, 10);
    return open.some((other) => other.reference && !isPlatformReference(other.reference) && Number.parseInt(other.reference.number, 10) === value);
}

function bani(lei: number): number {
    return Math.round(lei * 100);
}
