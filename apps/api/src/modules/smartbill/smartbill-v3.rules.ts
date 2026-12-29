import type { SmartBillFailureKind } from './smartbill.rules';

/**
 * Reading SmartBill's V3 answers. V3 has its own shape: a Bearer token, cursor pages and errors as
 * `{ status, type, errors: [{ code, message }] }`, where V1 has `errorText`.
 */

/** A client as the account has it; an empty field is a field the office has not filled in. */
export interface ListedClient {
    name: string;
    address: string;
    city: string;
    county: string;
}

export interface ClientPage {
    clients: ListedClient[];
    hasNext: boolean;
    /** The cursor of the next page. */
    lastId: string | null;
}

const isRecord = (value: unknown): value is Record<string, unknown> => typeof value === 'object' && value !== null && !Array.isArray(value);
const textOf = (value: unknown): string => (typeof value === 'string' ? value : '');

/** `null` for an answer that is not a page of clients. */
export function readClientPage(body: unknown): ClientPage | null {
    if (!isRecord(body) || !Array.isArray(body.items) || !isRecord(body.pagination)) return null;
    const items = (body.items as unknown[]).filter(isRecord);
    const clients = items.flatMap((item) => {
        const name = textOf(item.name).trim();
        return name ? [{ name, address: textOf(item.address), city: textOf(item.city), county: textOf(item.county) }] : [];
    });
    const { next } = body.pagination;
    return { clients, hasNext: typeof next === 'string' && next !== '', lastId: textOf(items.at(-1)?.id) || null };
}

/** 401, 403 and the rest of the 4xx need a person: the token, its rights or the subscription. */
export function classifyV3Failure(status: number): SmartBillFailureKind {
    if (status === 429) return 'throttled';
    if (status === 401 || status === 403) return 'configuration';
    return status >= 400 && status < 500 ? 'refused' : 'ambiguous';
}

/** The status and SmartBill's own code (`invalid_api_key`, `subscription_not_valid`), for the log. */
export function describeV3Failure(status: number, body: unknown): string {
    const errors: unknown = isRecord(body) ? body.errors : null;
    const first: unknown = Array.isArray(errors) ? (errors as unknown[])[0] : null;
    const code = isRecord(first) ? textOf(first.code).slice(0, 80) : '';
    return `HTTP ${status}${code ? ` (${code})` : ''}`;
}
