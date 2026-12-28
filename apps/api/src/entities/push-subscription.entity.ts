import { Column, CreateDateColumn, Entity, Index, JoinColumn, ManyToOne, PrimaryGeneratedColumn } from 'typeorm';
import { User } from './user.entity';

/**
 * One browser that asked to be told things: a phone with the app installed, or a desktop tab.
 *
 * What a browser hands over when a person allows notifications: an address at its maker's push
 * service and two keys that encrypt what is sent there. A row per browser, not per person: the
 * office's phone and the laptop are two, and each can be turned off on its own.
 */
@Entity('push_subscriptions')
@Index('IDX_push_subscriptions_user_id', ['user'])
export class PushSubscription {
    @PrimaryGeneratedColumn('increment')
    id: number;

    @ManyToOne(() => User, { onDelete: 'CASCADE', nullable: false })
    @JoinColumn({ name: 'user_id' })
    user: User;

    /** The push service's address for this browser. Unique: subscribing again replaces the keys. */
    @Column({ type: 'text', unique: true })
    endpoint: string;

    @Column({ type: 'varchar', length: 255 })
    p256dh: string;

    @Column({ type: 'varchar', length: 255 })
    auth: string;

    @CreateDateColumn({ type: 'timestamptz' })
    createdAt: Date;
}
