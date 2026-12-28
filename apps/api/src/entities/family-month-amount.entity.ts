import { Column, CreateDateColumn, Entity, Index, JoinColumn, ManyToOne, PrimaryGeneratedColumn, UpdateDateColumn } from 'typeorm';
import { decimalAsNumber } from './decimal.transformer';
import { Profile } from './profile.entity';
import { User } from './user.entity';

/**
 * What one family pays for one month, when the school agreed on something other than the price.
 *
 * A few families have a sum of their own. It is not a price rule, on purpose: somebody types it on
 * the issuing screen, for that month, and it replaces the calculation and its discounts whole. A row
 * rather than a field on the issuing call, so the automatic issue reads the same number a person set.
 *
 * Frozen with the invoice, like `SessionCountOverride`, which corrects a count of classes.
 */
@Entity('family_month_amounts')
@Index('UQ_family_month_amount', ['parent', 'monthIssued'], { unique: true })
@Index('IDX_family_month_amounts_created_by_id', ['createdBy'])
export class FamilyMonthAmount {
    @PrimaryGeneratedColumn('increment')
    id: number;

    @ManyToOne(() => Profile, { nullable: false, onDelete: 'CASCADE' })
    @JoinColumn({ name: 'parent_id' })
    parent: Profile;

    /** The teaching month, `YYYY-MM`, as on an invoice. */
    @Column({ type: 'varchar', length: 7 })
    monthIssued: string;

    /** Zero is an answer: nothing to pay this month. */
    @Column({ type: 'decimal', precision: 10, scale: 2, transformer: decimalAsNumber })
    amount: number;

    @ManyToOne(() => User, { nullable: true, onDelete: 'SET NULL' })
    @JoinColumn({ name: 'created_by_id' })
    createdBy: User | null;

    @CreateDateColumn({ type: 'timestamptz' })
    createdAt: Date;

    @UpdateDateColumn({ type: 'timestamptz' })
    updatedAt: Date;
}
