import type { Child } from './child';
import type { ISODateTime } from './common';

export type ParentRelation = 'mother' | 'father' | 'other';

/** The client a family is invoiced as, exactly as SmartBill has it. */
export interface SmartBillClient {
    name: string;
    address: string;
    /** `Sector 1`…`Sector 6` in Bucharest: e-Factura refuses the city alone. */
    city: string;
    county: string;
}

/** A family about to be invoiced, or already invoiced and waiting, with no SmartBill client. */
export interface FamilyWithoutClient {
    parentId: number;
    name: string;
    /** What the platform knows, to start the form from. */
    suggested: SmartBillClient;
}

/** What a list pasted from SmartBill did. */
export interface PastedClientsResult {
    read: number;
    linked: number;
    /** Clients no family took, to choose from by hand. */
    left: SmartBillClient[];
}

/** What reading the client list from SmartBill did. */
export interface ClientRefreshResult {
    /** False when the platform has no V3 token, so the office links by hand. */
    automatic: boolean;
    problem: 'access' | 'unreachable' | null;
    linked: number;
    updated: number;
    /** Families whose client is in SmartBill without an address, or without its sector. */
    incomplete: number[];
    left: SmartBillClient[];
}

/**
 * Contact fields are nullable in `profile.entity.ts`. An admin can create a profile with nothing but
 * a first and last name.
 */
export interface ProfileSummary {
    id: number;
    firstName: string;
    lastName: string;
    email?: string | null;
    phone?: string | null;
    address?: string | null;
    /**
     * Who to call when a child is hurt and the parent does not answer. Required of a parent who
     * registers (E11/S2), absent on the profiles an admin types in from a phone call — hence
     * nullable here, like the contact fields above it.
     */
    emergencyContactName?: string | null;
    emergencyContactRelation?: string | null;
    emergencyContactPhone?: string | null;
    /** What the main contact is to the children. The main contact is who gets the invoices and the mail. */
    relation?: ParentRelation | null;
    /** The other parent: somebody to call, never a second account or a second invoice. */
    secondFirstName?: string | null;
    secondLastName?: string | null;
    secondPhone?: string | null;
    secondEmail?: string | null;
    secondRelation?: ParentRelation | null;
    /** The second parent gets the school's messages; the main one stays the name on them. */
    messagesToSecond?: boolean;
    /** `null` until the office links the family to its client in SmartBill. */
    smartBillClient?: SmartBillClient | null;
    /**
     * Whether the family agreed to hear from the school beyond their own business — E17/S4.
     *
     * Gates marketing and nothing else. Invoices, receipts, a cancelled class and the child's own
     * work are the school performing its contract, and are never on a checkbox.
     */
    marketingOptIn: boolean;
    /**
     * When the family asked for its data to be erased, and when it was carried out — E07/S4.
     *
     * `string`, not `Date`: this describes the wire, and `JSON.stringify` is what a controller
     * returns. Both nullable and both usually null — a family that has not asked has neither.
     *
     * The family page reads `erasureRequestedAt` to show the request standing rather than offering it
     * again, and `erasedAt` is what tells a screen that an emptied row is a shell rather than a
     * family nobody has filled in yet.
     */
    erasureRequestedAt?: string | null;
    erasedAt?: string | null;
    /**
     * The day the school recorded that the family left — E04/S5. `YYYY-MM-DD`, a day and not an
     * instant: it is the day the retention term of E22/S3 is counted from, and a calendar is what
     * anybody checks it against. `null` for every family still here.
     */
    withdrawnAt?: string | null;
}

export interface Profile extends ProfileSummary {
    children: Child[];
}
