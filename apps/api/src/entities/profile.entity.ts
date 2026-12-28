import { Entity, PrimaryGeneratedColumn, Column, OneToOne, JoinColumn, OneToMany } from 'typeorm';
import { User } from './user.entity';
import { Child } from './child.entity';
import { Invoice } from './invoice.entity';
import { Discount } from './discount.entity';

/** What a parent is to the children of the family. A value on the row, labelled in Romanian by the screens. */
export const PARENT_RELATIONS = ['mother', 'father', 'other'] as const;
export type ParentRelation = (typeof PARENT_RELATIONS)[number];

/** A client as SmartBill has it. `city` is `Sector 1`…`Sector 6` in Bucharest, as e-Factura asks. */
export interface SmartBillClient {
    name: string;
    address: string;
    city: string;
    county: string;
}

@Entity('profiles')
export class Profile {
    @PrimaryGeneratedColumn('increment')
    id: number;

    @OneToOne(() => User, { nullable: true, onDelete: 'SET NULL' })
    @JoinColumn({ name: 'user_id' })
    user?: User | null;

    /**
     * Unique twice over. `unique` here compares exactly; `UQ_profiles_email_lower`, from the
     * `ProfileEmailIgnoringCase` migration, compares the way every lookup reads the column —
     * `lower(email)` at registration, in the profile edits and in `forgot-password`. Without it
     * `Ana@Example.com` could sit beside `ana@example.com`, one mailbox, and the reset link go to
     * whichever row `getOne()` met first. TypeORM cannot describe an expression index, so it is not
     * declared here; it also leaves one alone, so the drift check does not read it as a stranger.
     */
    @Column({ unique: true, length: 255, nullable: true })
    email?: string;

    @Column({ unique: true, type: 'varchar', length: 30, nullable: true })
    phone?: string;

    @Column({ type: 'varchar', length: 100 })
    firstName: string;

    @Column({ type: 'varchar', length: 100 })
    lastName: string;

    @Column({ type: 'varchar', length: 255, nullable: true })
    address?: string;

    /**
     * Who to call when a child is hurt at the school and the parent's own number rings out.
     *
     * The three columns below are required of a parent who registers (E11/S2) and left nullable in
     * the schema, because the other road to a `Profile` — an admin typing a family in from a phone
     * call — is a deliberate flow that has never had them. Requiring them in the column would break
     * that flow to enforce a rule that belongs to one of the two doors, not to the room.
     *
     * This is the *only* field kept from the child-safety proposal (E11/D4). Health data, incident
     * notes and authorised pick-up persons are out of scope in writing, so that they are not added
     * back one field at a time on the grounds that the neighbouring column already exists.
     */
    @Column({ type: 'varchar', length: 200, nullable: true })
    emergencyContactName?: string;

    /** How that person is related to the child — "bunica", "unchi". Free text; nobody enumerates families. */
    @Column({ type: 'varchar', length: 100, nullable: true })
    emergencyContactRelation?: string;

    /** Not unique, unlike `phone`: two siblings' families may well name the same grandparent. */
    @Column({ type: 'varchar', length: 30, nullable: true })
    emergencyContactPhone?: string;

    /** What the main contact is to the children: `mother`, `father` or `other`. Null when nobody said. */
    @Column({ type: 'varchar', length: 20, nullable: true })
    relation?: ParentRelation | null;

    /**
     * The other parent. A family is one row with two people on it, not two rows: the children, the
     * invoices and the discounts belong to the family, and a second row would split them.
     *
     * The main contact above stays the one invoices are written to and mail is sent to. The second
     * parent is somebody to call, so nothing here is unique or required: separated parents with
     * children in two families may well share a number.
     */
    @Column({ type: 'varchar', length: 100, nullable: true })
    secondFirstName?: string | null;

    @Column({ type: 'varchar', length: 100, nullable: true })
    secondLastName?: string | null;

    @Column({ type: 'varchar', length: 30, nullable: true })
    secondPhone?: string | null;

    @Column({ type: 'varchar', length: 255, nullable: true })
    secondEmail?: string | null;

    @Column({ type: 'varchar', length: 20, nullable: true })
    secondRelation?: ParentRelation | null;

    /**
     * The invoice is written to one parent and sent to the other: `true` when the second parent is
     * the one the school writes to. Read through `familyContact`.
     */
    @Column({ type: 'boolean', default: false })
    messagesToSecond: boolean;

    /**
     * The client this family is invoiced as, copied from SmartBill. Null until the office says the
     * client exists there: the platform never creates one, and the family's invoices wait for it.
     */
    @Column({ type: 'jsonb', nullable: true })
    smartBillClient?: SmartBillClient | null;

    @OneToMany(() => Child, (child) => child.parent)
    children: Child[];

    @OneToMany(() => Invoice, (invoice) => invoice.parent)
    invoices: Invoice[];

    @OneToMany(() => Discount, (discount) => discount.parent)
    discounts: Discount[];

    /**
     * Whether the family agreed to hear from the school about anything other than their own
     * business — E17/S4.
     *
     * **Defaults to false**, and that is a decision rather than a shrug: consent nobody gave is not
     * consent, and a column defaulting to true would make the first newsletter the moment the
     * school discovers whether it was allowed to send it. A parent turns it on from their own
     * settings.
     *
     * It gates marketing and nothing else. Invoices, receipts, a cancelled class and the child's
     * own work are the school performing its contract, and they are never on a checkbox — if they
     * were, refusing marketing would cost a family the things they are owed, and the consent would
     * stop being freely given, which would invalidate it for marketing too.
     */
    @Column({ type: 'boolean', default: false })
    marketingOptIn: boolean;

    /**
     * What the „nu mai vreau" link in a marketing e-mail carries — E17 S4.
     *
     * Legea 506/2004 art. 12 asks that every promotional message let the reader refuse from inside
     * the message, and GDPR art. 7 alin. 3 that withdrawing be as easy as consenting. The toggle in
     * the portal is not that: it is behind a login, on a device that is often not the one the
     * e-mail was opened on. So each family carries a secret the link can be built from.
     *
     * **The link only ever turns marketing off.** That is what makes a stable, non-expiring token
     * the right shape here rather than the expiring kind `EmailConfirmation` uses: a newsletter from
     * eight months ago has to still work, and the worst a leaked link can do is stop a newsletter —
     * whereas one that could switch consent *on* would be a way to sign a family up for it.
     *
     * Generated in the application, like `projects.publicId` and for the same reason: a
     * `DEFAULT gen_random_uuid()` reads as drift to `check:schema` on every run, and a guard that
     * fails on every pull request stops being read. 32 bytes of `randomBytes`, base64url — the
     * length is not a guess, it is what makes guessing one pointless.
     *
     * By a **subscriber**, `ProfileTokenSubscriber`, not the `@BeforeInsert` this started as: an
     * entity hook only fires when what is being saved is an instance of the class, and `register`
     * writes `manager.save(Profile, { … })` with a plain literal. With the hook, registration died
     * on this column's not-null constraint.
     *
     * **`select: false`, like `User.passwordHash`, and for the same reason.** `GET /profiles` reads
     * whole entities through a query builder, so without this the admin listing would carry every
     * family's token to a browser — a bearer secret in a payload nobody needs it in. The one reader
     * asks for it by name: the announcement's audience query, on its way to `queueMarketing`.
     * Inserts and `update()` still write it, because `select` governs reads.
     */
    @Column({ type: 'varchar', length: 64, unique: true, select: false })
    unsubscribeToken: string;

    /**
     * When the family asked for the account to be erased — E07 S4.
     *
     * A column rather than a table: a request is one fact about one family, it is either standing or
     * it is not, and a second request before the first is served is the same request made twice.
     * Cleared when the office declines or the family changes its mind; the erasure itself sets
     * `erasedAt` and leaves this as the day the clock started.
     */
    @Column({ type: 'timestamptz', nullable: true })
    erasureRequestedAt: Date | null;

    /**
     * When the erasure was carried out.
     *
     * The row survives it, because the invoices point here and accounting law keeps them (E04 S5:
     * the fiscal document is SmartBill's, but the evidence of what a family paid is ours). What is
     * left is a shell: no name, no address, no way to reach anybody. This column is what tells the
     * screens that the shell is a shell rather than a family nobody has filled in yet.
     */
    @Column({ type: 'timestamptz', nullable: true })
    erasedAt: Date | null;

    /**
     * The day the school recorded that the family left — E04/S5, the first half of the road E22/S3
     * finishes.
     *
     * **Recorded, never inferred.** A job deciding "inactive for N months" on its own would erase
     * exactly the family that took a term off, which is why this is an admin's act with a day on it,
     * taken back until the term runs out. `RetentionService` counts the term from it and erases the
     * family when it has run, through the same erasure a family can ask for (E07/S4).
     *
     * A `date`, not a timestamp: the term is counted in calendar days on the school's clock, and a
     * calendar is what anybody checks "twelve months after" against. It survives the erasure, like
     * `erasedAt`: the shell keeps the reason it is a shell.
     */
    @Column({ type: 'date', nullable: true })
    withdrawnAt: string | null;
}

/**
 * Whether the family has told the school everything it needs before a child sits in a room.
 *
 * A function rather than a column, for the same reason `isAccountActive` is one: a stored flag is a
 * third fact free to disagree with the fields it summarises, and it would be wrong for exactly as
 * long as nobody ran something to correct it.
 *
 * The list is the one E11/S2 settled and D8 closed — contact details plus an emergency contact —
 * minus the parts an account already carries. `firstName` and `lastName` are not checked: every
 * door into a `Profile` requires them, so a row without them cannot exist.
 *
 * **A profile with no account attached is never incomplete.** Those are the school's own rows: the
 * family an admin typed in from a phone call, and the shell the public trial form writes with no
 * email and no phone at all (E20/S2). Neither has anybody to ask, and holding a trial booking to a
 * standard only a registered parent can meet would put the barrier back exactly where E20 removed
 * it.
 */
export function isProfileComplete(
    profile: Pick<Profile, 'email' | 'phone' | 'address' | 'emergencyContactName' | 'emergencyContactRelation' | 'emergencyContactPhone'>,
): boolean {
    const filled = (value: string | null | undefined): boolean => typeof value === 'string' && value.trim().length > 0;
    return (
        filled(profile.email) &&
        filled(profile.phone) &&
        filled(profile.address) &&
        filled(profile.emergencyContactName) &&
        filled(profile.emergencyContactRelation) &&
        filled(profile.emergencyContactPhone)
    );
}
