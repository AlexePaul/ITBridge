import { Check, Column, Entity, PrimaryColumn } from 'typeorm';

/**
 * How the school bills, as switches the office can press. One row, `id = 1`, held by the check.
 *
 * `autoPreview*` is the automation's memory between two mornings: it says which month was announced
 * to the office and when, so the invoices leave the day after the announcement and never the same
 * day. Kept here rather than derived from the outbox, whose rows are deleted by retention.
 */
@Entity('billing_settings')
@Check('CHK_billing_settings_single_row', '"id" = 1')
export class BillingSettings {
    @PrimaryColumn({ type: 'integer' })
    id: number;

    /** Whether the month's invoices are issued by themselves. Off until somebody turns it on. */
    @Column({ type: 'boolean', default: false })
    autoInvoicing: boolean;

    /** The first month the automation may issue, set when it is turned on. `YYYY-MM`. */
    @Column({ type: 'varchar', length: 7, nullable: true })
    autoSince: string | null;

    /** The month announced to the office and waiting for its morning. */
    @Column({ type: 'varchar', length: 7, nullable: true })
    autoPreviewMonth: string | null;

    /** The school day it was announced on. */
    @Column({ type: 'date', nullable: true })
    autoPreviewDay: string | null;

    /**
     * The last day the bank statements loaded so far speak about. No reminder goes out about an invoice
     * due after it: the family may have paid, and nobody has looked yet.
     */
    @Column({ type: 'date', nullable: true })
    statementThrough: string | null;
}
