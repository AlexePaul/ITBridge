import { Injectable, Logger } from '@nestjs/common';
import { InjectRepository } from '@nestjs/typeorm';
import { FindOptionsWhere, Repository } from 'typeorm';
import { sendNotification, WebPushError } from 'web-push';
import { PushSubscription } from 'src/entities/push-subscription.entity';
import { Role } from 'src/enum/role.enum';
import { User } from 'src/entities/user.entity';
import { officeAddress } from 'src/modules/mail/office-address';
import { SubscribePushDto } from './dto/pushSubscription.dto';
import { vapidKeys } from './vapid';

/** What a phone shows, and where a tap goes. */
export interface PushMessage {
    title: string;
    body: string;
    /** A path inside the app, opened by a tap. */
    url: string;
    /** Two messages with one tag are one notification on the screen, the newer over the older. */
    tag: string;
    /** How long a phone that is off may still get it; half a day unless said. */
    ttlSeconds?: number;
}

/** How long the push service keeps a message for a phone that is off. A register alert is stale after. */
const TIME_TO_LIVE_SECONDS = 12 * 60 * 60;

/**
 * Notifications on the office's phones.
 *
 * **They add to the mail, never replace it.** A push service may drop a message and says nothing
 * about it, so everything sent here has its row in the outbox or its line on a screen as well. For
 * the same reason nothing here throws: a phone that cannot be reached must not cost the job that
 * tried to tell it something.
 *
 * What is sent is read on a lock screen, so it names groups, counts and hours, never a child.
 */
@Injectable()
export class PushService {
    private readonly logger = new Logger('Push');

    constructor(@InjectRepository(PushSubscription) private readonly subscriptions: Repository<PushSubscription>) {}

    publicKey(): string {
        return vapidKeys().publicKey;
    }

    /**
     * Remembers a browser, under whoever is signed in on it now, and says hello the first time, to
     * prove it works. The app says the same subscription again at every opening; that is not news.
     */
    async subscribe(userId: number, dto: SubscribePushDto): Promise<void> {
        const known = await this.subscriptions.existsBy({ endpoint: dto.endpoint });
        const row = { endpoint: dto.endpoint, p256dh: dto.keys.p256dh, auth: dto.keys.auth, user: { id: userId } };
        await this.subscriptions.upsert(row, ['endpoint']);
        if (known) return;
        const saved = await this.subscriptions.findOneOrFail({ where: { endpoint: dto.endpoint } });
        await this.sendTo([saved], {
            title: 'Notificările sunt pornite',
            body: 'Te anunț când începe o oră și când a rămas o prezență nefăcută.',
            url: '/admin/dashboard',
            tag: 'push-enabled',
        });
    }

    async unsubscribe(userId: number, endpoint: string): Promise<void> {
        await this.subscriptions.delete({ endpoint, user: { id: userId } });
    }

    /** Tells every browser of every account. Returns how many took the message. */
    async notifyOffice(message: PushMessage): Promise<number> {
        return this.notify({}, message);
    }

    /** Tells the admins alone: what only they act on, like telling families a holiday takes the class. */
    async notifyAdmins(message: PushMessage): Promise<number> {
        return this.notify({ user: { role: Role.ADMIN } }, message);
    }

    /**
     * Tells the one person a class is about. With nobody assigned, or no phone of theirs reached, the
     * whole office hears instead: a reminder nobody got looks exactly like a register nobody forgot.
     */
    async notifyTeacher(teacher: Pick<User, 'id'> | null, message: PushMessage): Promise<number> {
        const reached = teacher ? await this.notify({ user: { id: teacher.id } }, message) : 0;
        return reached > 0 ? reached : this.notifyOffice(message);
    }

    private async notify(where: FindOptionsWhere<PushSubscription>, message: PushMessage): Promise<number> {
        try {
            const rows = await this.subscriptions.find({ where });
            return await this.sendTo(rows, message);
        } catch (error: unknown) {
            this.logger.warn(`Could not send a notification: ${error instanceof Error ? error.message : String(error)}`);
            return 0;
        }
    }

    private async sendTo(rows: PushSubscription[], message: PushMessage): Promise<number> {
        const outcomes = await Promise.all(rows.map((row) => this.sendOne(row, message)));
        return outcomes.filter(Boolean).length;
    }

    private async sendOne(row: PushSubscription, message: PushMessage): Promise<boolean> {
        try {
            const { ttlSeconds, ...shown } = message;
            await this.deliver(row, JSON.stringify(shown), ttlSeconds);
            return true;
        } catch (error: unknown) {
            const status = error instanceof WebPushError ? error.statusCode : null;
            // The browser is gone or took its permission back: the push service says so for good.
            if (status === 404 || status === 410) {
                await this.subscriptions.delete({ id: row.id });
                return false;
            }
            // The endpoint stays out of the log: it is an address anybody holding the key can write to.
            this.logger.warn(`Subscription ${row.id} was not reached (${status ?? 'no answer'}).`);
            return false;
        }
    }

    /** The one line that leaves the machine; the tests stand in for it. */
    async deliver(row: Pick<PushSubscription, 'endpoint' | 'p256dh' | 'auth'>, payload: string, ttlSeconds = TIME_TO_LIVE_SECONDS): Promise<void> {
        const { publicKey, privateKey } = vapidKeys();
        await sendNotification({ endpoint: row.endpoint, keys: { p256dh: row.p256dh, auth: row.auth } }, payload, {
            vapidDetails: { subject: `mailto:${officeAddress()}`, publicKey, privateKey },
            TTL: ttlSeconds,
            urgency: 'high',
            timeout: 10_000,
        });
    }
}
