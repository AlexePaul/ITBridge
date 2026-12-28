import { Repository } from 'typeorm';
import { Discount } from 'src/entities/discount.entity';
import { FamilyMonthAmount } from 'src/entities/family-month-amount.entity';

/**
 * The discounts the invoice of a month may mention: the ones its sum was computed from.
 *
 * None when the office typed the sum itself (`FamilyMonthAmount`): the discounts never entered it,
 * and a document that says "include reducerea" above it states something untrue. Both the rows are
 * frozen once the month is invoiced, so reading them when the document is made is safe.
 */
export async function discountsInInvoice(discounts: Repository<Discount>, parentId: number, monthIssued: string): Promise<Discount[]> {
    const where = { parent: { id: parentId }, monthIssued };
    if (await discounts.manager.exists(FamilyMonthAmount, { where })) return [];
    return discounts.find({ where, order: { id: 'ASC' } });
}
