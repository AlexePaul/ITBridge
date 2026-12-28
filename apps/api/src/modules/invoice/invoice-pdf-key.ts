import type { Invoice } from 'src/entities/invoice.entity';

/**
 * Where SmartBill's PDF of an invoice is kept in the bucket.
 *
 * On its own so the fiscal queue can use it without importing `InvoiceService`, which imports the
 * queue. Only the fiscal document is written here: the platform's own drawing is made on every
 * download and never kept, so it can never be served where SmartBill's belongs.
 *
 * **The key names the row, not the id** (QA of 27 September 2026). An id comes back: `pnpm seed`
 * empties the tables and not the bucket, a restore from backup rewinds the sequence, and the next
 * invoice issued with that id found the document of the one before it — Horia Barbu downloaded his
 * August invoice and read Florin Marin's name, address and amount. The row's `createdAt` goes in
 * the key, so a recycled id is a key nothing has written yet.
 */
export function invoicePdfKey(invoice: Pick<Invoice, 'id' | 'monthIssued' | 'createdAt'>): string {
    const born = new Date(invoice.createdAt).getTime();
    // A row read without its `createdAt` would name `…-NaN.pdf`, the one key every such row shares:
    // exactly the collision this key exists to prevent. Refused, so it fails where it is written.
    if (!Number.isFinite(born)) throw new Error(`Invoice ${invoice.id} was read without createdAt; its PDF has no key.`);
    return `invoices/${invoice.monthIssued}/${invoice.id}-${born}.pdf`;
}
