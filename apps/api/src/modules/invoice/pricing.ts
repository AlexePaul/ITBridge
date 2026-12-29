import { DiscountType } from 'src/enum/discount-type.enum';

/**
 * The price of a family, in one place, so the invoice, the screens and the seed cannot disagree.
 *
 * The unit is a session: 87.50 lei for an only child, 75 for each of two siblings, 62.50 from the
 * third on. A four-session month therefore comes to 350, 600 and 850, the monthly figures families
 * know; the public site quotes the first two (`apps/web/shared/courses.ts`).
 */

/**
 * What one session costs for an only child.
 *
 * The unit is the **session**, not the month. That is how the school has always actually charged —
 * hours held in the month, times the rate — and the flat monthly figure was a description of a
 * four-session month, not a price. Keeping the month as the unit meant a February with two classes
 * cost the same as a March with five, which nobody intended and the school corrected by hand every
 * month with a calculator.
 *
 * 350 / 4 = 87.50, so the number families already know is unchanged: a normal month still comes to
 * 350 lei. Only the short months are now right.
 */
export const ONLY_CHILD_PER_SESSION = 87.5;

/**
 * What one session costs for each of two siblings: 150 for the pair, 75 when only one of them is
 * billed for it (the school, 29 December 2026). Until then the two were 87.50 and 62.50, the same
 * 150 together, and a session billed to one alone cost more or less depending on which child it was.
 */
export const SIBLING_PER_SESSION = 75;

/** From the third child on. Keeps three siblings at the 212.50 a session they already pay. */
export const FURTHER_SIBLING_PER_SESSION = 62.5;

/** What a full four-session month comes to. Kept for the public site, which quotes a monthly figure. */
export const ONLY_CHILD_MONTHLY = ONLY_CHILD_PER_SESSION * 4;

/**
 * The list price for a family of `childCount` children, before discounts.
 *
 * Returns 0 for a family with no children rather than throwing: whether that is an error is the
 * caller's question, and `InvoiceService` already answers it with a 404 before getting here.
 */
export function monthlyAmountFor(childCount: number): number {
    return amountForSessions(Array.from({ length: Math.max(0, childCount) }, () => 4));
}

/**
 * What one session costs for each child, in the order given.
 *
 * One entry per child with classes in the month, **a child billed for none included**: a sibling who
 * stayed home all month is still a sibling, so the other pays 75 and not the only child's price.
 *
 * The lower rate from the third child on goes to those with the fewest sessions. Sorting is what
 * keeps the amount from depending on the order of rows in a query.
 */
export function ratesPerSession(sessionsPerChild: number[]): number[] {
    if (sessionsPerChild.length === 1) return [ONLY_CHILD_PER_SESSION];

    const ranked = sessionsPerChild.map((_, index) => index).sort((a, b) => sessionsPerChild[b] - sessionsPerChild[a] || a - b);
    const rates = new Array<number>(sessionsPerChild.length);
    ranked.forEach((child, rank) => (rates[child] = rank < 2 ? SIBLING_PER_SESSION : FURTHER_SIBLING_PER_SESSION));
    return rates;
}

/**
 * What a family owes for one month, from the sessions each of their children is billed for.
 *
 * Fractions are real here, so the total is rounded to the bani rather than left to float arithmetic.
 */
export function amountForSessions(sessionsPerChild: number[]): number {
    const rates = ratesPerSession(sessionsPerChild);
    return roundToBani(sessionsPerChild.reduce((sum, sessions, child) => sum + sessions * rates[child], 0));
}

/** Two decimals, without the floating-point tail. Money on an invoice has to add up on paper. */
export function roundToBani(value: number): number {
    return Math.round(value * 100) / 100;
}

/** Enough of a `Discount` to price it. Keeps this module free of the entity and of TypeORM. */
export interface PricedDiscount {
    type: DiscountType;
    value: number;
}

/**
 * What a set of discounts takes off a list price — E15/S5.
 *
 * **Every percentage is of the list price**, never of a running total, so the order the discounts
 * happen to come back from the database in cannot change the invoice. That is the same property
 * `amountForSessions` buys by sorting, and for the same reason: an amount that depends on row order
 * is an amount nobody can check.
 *
 * The consequence, stated because it is a choice and not an accident: two 50% discounts take the
 * invoice to zero rather than to a quarter. That is the reading anybody would expect from "half off
 * and half off again", and the alternative — compounding — quietly makes a discount worth less than
 * its name says.
 *
 * **The discount is rounded here, not at the end.** 25% of 262.50 is 65.625, which no invoice can
 * hold; rounding it to 65.63 and letting the total follow gives 196.87, an arithmetic a parent can
 * check on paper. Rounding only the total would print a 65.63 line beside a 196.88 total, and those
 * two do not add up — which is the same principle as `roundToBani` itself, applied one step earlier.
 */
export function discountTotal(listPrice: number, discounts: PricedDiscount[]): number {
    let off = 0;
    for (const discount of discounts) {
        off += discount.type === DiscountType.PERCENT ? (listPrice * discount.value) / 100 : discount.value;
    }
    return roundToBani(off);
}

/**
 * The list price with discounts applied, floored at zero.
 *
 * The floor is not cosmetic. Discounts are entered by hand, so a typo — or several discounts on one
 * month — could otherwise produce a negative invoice, which is a credit note the school never meant
 * to issue and which no downstream code expects. A discount larger than the invoice is capped and
 * the surplus is simply lost, because carrying it forward would be a decision nobody has made.
 */
export function amountAfterDiscounts(childCount: number, discounts: PricedDiscount[]): number {
    const list = monthlyAmountFor(childCount);
    return roundToBani(Math.max(0, list - discountTotal(list, discounts)));
}

/** The session-based amount with the month's discounts taken off, floored at zero for the same reason. */
export function sessionAmountAfterDiscounts(sessionsPerChild: number[], discounts: PricedDiscount[]): number {
    const list = amountForSessions(sessionsPerChild);
    return roundToBani(Math.max(0, list - discountTotal(list, discounts)));
}
