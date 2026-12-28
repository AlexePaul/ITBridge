import type { Child } from './child';
import type { ISODateTime } from './common';
import type { ApprovalStatus } from './user';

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

/**
 * Contact fields are nullable in `profile.entity.ts`. An admin can create a profile with nothing but
 * a first and last name, and `GET /users/without-profile` serves the later account linking.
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
     * When the family asked for the account to be erased, and when it was carried out — E07/S4.
     *
     * `string`, not `Date`: this describes the wire, and `JSON.stringify` is what a controller
     * returns. Both nullable and both usually null — a family that has not asked has neither.
     *
     * The portal reads `erasureRequestedAt` to show the request standing rather than offering it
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
    /** Derived, not stored: tells whether the profile has a `User` attached. */
    hasUser?: boolean;
    /**
     * The account's gates, as the office reads them on the family page — present only for an admin,
     * `null` for a family with no account. The state and the day of the decision, never the admins'
     * note on it: a family reads its own profile through the same route.
     */
    account?: ProfileAccount | null;
}

/** The account behind a family, for the office — `Profile.account`. */
export interface ProfileAccount {
    userId: number;
    approvalStatus: ApprovalStatus;
    approvalDecidedAt: ISODateTime | null;
    emailConfirmed: boolean;
    /**
     * Created from a claim link and not attached to the family yet: it waits for the office's
     * approval, which attaches it. `hasUser` stays `false` meanwhile — the family has no account
     * the portal would show its data to.
     */
    viaClaim: boolean;
    /** Terms §14: since when the account is suspended — `null` while it may be used. */
    suspendedAt: ISODateTime | null;
    /** The reason the family was mailed with the suspension; the office's to read and to lift. */
    suspensionReason: string | null;
}
