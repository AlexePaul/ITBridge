import { Raw, type EntityManager, type FindOperator, type FindOptionsWhere } from 'typeorm';
import { sameAddress } from 'src/common/same-address';
import type { Lead } from 'src/entities/lead.entity';
import type { OutboxMessage } from 'src/entities/outbox-message.entity';
import type { Profile } from 'src/entities/profile.entity';

/**
 * As much of a family as either privacy flow needs to find the rows that are theirs.
 *
 * `null` as well as `undefined`, unlike `Profile`'s own `email?: string`: both columns are nullable
 * and the erasure itself writes `null` into them, so a row read back from the database really does
 * carry it.
 */
export interface FamilyIdentity {
    id: Profile['id'];
    email?: string | null;
    phone?: string | null;
}

/**
 * Which `leads` rows belong to a family — E07/S4.
 *
 * **The link is not enough.** `Lead.profile` is written by exactly one caller, the public trial
 * form (E20/S2), which creates a shell profile as it books. A lead an admin types in from a phone
 * call has `profile` and `child` both null and no way to acquire either, so the family that first
 * rang the school and only later registered has a row carrying their name, their address, their
 * telephone number and their child's name and date of birth, with nothing pointing at it. Matched
 * by the link alone, the export does not return that row and the erasure does not delete it — and
 * the whole content of the second failure is that the school told a family their data was gone
 * while it was not.
 *
 * So the address is used as well, exactly as the outbox already is and for the same stated reason:
 * a table with no usable relation is searched by what the family is reachable at. Only the
 * office writes a profile, so its address can be trusted for that.
 *
 * **What it still cannot find** is a lead left at an address the family has since changed. That is
 * the same blind spot the outbox has, it has the same cause — no relation, only an address, and no
 * history of addresses — and it is written down here rather than discovered later.
 */
export function leadsOfFamily(family: FamilyIdentity): FindOptionsWhere<Lead>[] {
    const clauses: FindOptionsWhere<Lead>[] = [{ profile: { id: family.id } }];
    const { email, phone } = family;
    if (email) clauses.push({ parentEmail: sameMailbox(email) });
    if (phone) clauses.push({ parentPhone: phone });
    return clauses;
}

/**
 * An address as the rest of the platform reads one: one mailbox, whatever its capitals — the rule of
 * `sameAddress` and of `UQ_profiles_email_lower`. These three lookups compared exactly, so the family
 * registered as `Ana.Pop@gmail.com` did not find the enquiry the office typed as `ana.pop@gmail.com`,
 * and the erasure left that child's name and birth date behind (review of 25 September 2026).
 */
function sameMailbox(email: string): FindOperator<string> {
    // `Raw` is typed as returning `FindOperator<any>` whatever it is given. Narrowed from `unknown`
    // rather than asserted twice, which `lint:fix` would strip — see CLAUDE.md on `lint:fix` and types.
    const operator: unknown = Raw((column) => `lower(${column}) = lower(:mailbox)`, { mailbox: email.trim() });
    return operator as FindOperator<string>;
}

/**
 * Which `outbox` rows belong to a family: those written to it (`OutboxMessage.profile`) and, for rows
 * older than that column or written without it, those sent to its address.
 *
 * The link is the family the message was addressed to, never the family it was about — the office's
 * notices carry none — so an erasure that follows it takes the family's copies and leaves the
 * school's. The address stays for the rows the link cannot reach, exactly as `leadsOfFamily` keeps
 * it; with no address, the link alone. Never an empty list: `where: []` is no condition, and
 * an erasure would take the whole queue.
 */
export function messagesOfFamily(family: FamilyIdentity): FindOptionsWhere<OutboxMessage>[] {
    const clauses: FindOptionsWhere<OutboxMessage>[] = [{ profile: { id: family.id } }];
    const { email } = family;
    if (email) clauses.push({ to: sameMailbox(email) });
    return clauses;
}

/** Whether a lead with no link belongs to this family by address — the retention pass's question. */
export function claimsLead(family: FamilyIdentity, lead: Pick<Lead, 'parentEmail' | 'parentPhone'>): boolean {
    const { email, phone } = family;
    return Boolean((email && lead.parentEmail && sameAddress(email, lead.parentEmail)) || (phone && phone === lead.parentPhone));
}

/**
 * The bank accounts that pay for this family and for no other — E16/S8. A statement line that never
 * became a payment has no link to anybody, but one from an account like these is the family's all the
 * same: their name and their child's stand in it. An account that paid for two families is left alone.
 */
export async function accountsOnlyOfFamily(manager: EntityManager, profileId: number): Promise<string[]> {
    const rows = await manager.query<{ iban: string }[]>(
        `SELECT l."payerIban" AS iban
           FROM bank_statement_lines l
           JOIN payments p ON p.id = l.payment_id
           JOIN invoices i ON i.id = p.invoice_id
          WHERE l."payerIban" IS NOT NULL AND p.status IN ('succeeded', 'initiated')
          GROUP BY l."payerIban"
         HAVING bool_and(i.parent_id = $1)`,
        [profileId],
    );
    return rows.map((row) => row.iban);
}
