import { INestApplication } from '@nestjs/common';
import { DataSource } from 'typeorm';
import request from 'supertest';
import { App } from 'supertest/types';
import { createAdmin, createFamily, createTestApp, TestUser, truncateAll } from './helpers';
import { OutboxMessage } from 'src/entities/outbox-message.entity';
import { OutboxStatus } from 'src/enum/outbox-status.enum';
import { MailService } from 'src/modules/mail/mail.service';
import { OutboxService } from 'src/modules/mail/outbox.service';
import { STUCK_AFTER_MINUTES } from 'src/modules/mail/outbox-health.rules';

/**
 * „Câte mesaje n-au ajuns la o familie" — E17/S5, over HTTP and against Postgres.
 *
 * The unit tests pin the arithmetic and the threshold. What only this suite can show is the part
 * that is SQL rather than TypeScript: `nextAttemptAt` is a `timestamptz`, and the whole third
 * number is a comparison against it. That comparison is the same shape as the one that made the
 * delivery log report an empty day between midnight and 03:00 Bucharest, so it is worth a real
 * database rather than a mocked builder.
 */
describe('Outbox health (e2e)', () => {
    let app: INestApplication<App>;
    let dataSource: DataSource;
    let admin: TestUser;

    beforeAll(async () => {
        ({ app, dataSource } = await createTestApp());
    });

    afterAll(async () => {
        await app.close();
    });

    beforeEach(async () => {
        await truncateAll(dataSource);
        admin = await createAdmin(app, 'admin.coada');
        // The suites run with sending off, which is the one case where nothing counts as stuck. Read
        // when the question is asked, so no timer starts: the dispatcher read it at boot.
        process.env.MAIL_OUTBOX_ENABLED = 'true';
    });

    afterEach(() => {
        process.env.MAIL_OUTBOX_ENABLED = 'false';
    });

    it('asks nobody to mend mail that is switched off on purpose', async () => {
        process.env.MAIL_OUTBOX_ENABLED = 'false';
        await queue(OutboxStatus.PENDING, minutesAgo(120));
        await queue(OutboxStatus.UNDELIVERABLE, minutesAgo(120));

        await expect(overview()).resolves.toMatchObject({ failed: 0, undeliverable: 0, stuck: 0 });
    });

    /** `MAIL_OUTBOX_ENABLED=office` (Paul, 31 December 2026): no family is written to, whatever is queued for one. */
    describe('mail to the office alone', () => {
        const OFFICE = 'office@itbridgeschool.com';

        const queued = async () => {
            const { profileId } = await createFamily(app, 'ana');
            const outbox = app.get(OutboxService);
            const past = new Date(Date.now() - 60_000 * 120);
            await outbox.queue({ to: 'Office@ITBridgeSchool.com', subject: 'birou', bodyText: '-' });
            await outbox.queue({ to: 'ana@example.com', subject: 'familie', bodyText: '-', profileId });
            await outbox.queue({ to: 'cerere@example.com', subject: 'cerere de pe site', bodyText: '-' });
            // A family typed with the school's own address is still a family.
            await outbox.queue({ to: OFFICE, subject: 'familie cu adresa biroului', bodyText: '-', profileId });
            await outbox.queueOrRecord({ email: null }, { subject: 'fără adresă', bodyText: '-', profileId });
            await dataSource.query('UPDATE outbox SET "nextAttemptAt" = $1, "createdAt" = $1', [past]);
        };

        it.each(['office', ' Office '])('sends the office its message and leaves every other one waiting (%j)', async (value) => {
            process.env.MAIL_OUTBOX_ENABLED = value;
            await queued();
            const send = jest.spyOn(app.get(MailService), 'send').mockResolvedValue(undefined as never);

            await app.get(OutboxService).dispatchPending({ pacingMs: 0 });

            expect(send.mock.calls.map(([message]) => message.subject)).toEqual(['birou']);
            const waiting = await dataSource.query<{ attempts: number }[]>(`SELECT attempts FROM outbox WHERE status = 'pending'`);
            expect(waiting.map((row) => row.attempts)).toEqual([0, 0, 0]);
            send.mockRestore();
        });

        it('counts as late only what was meant to leave', async () => {
            process.env.MAIL_OUTBOX_ENABLED = 'office';
            await queued();

            await expect(overview()).resolves.toMatchObject({ failed: 0, undeliverable: 0, stuck: 1 });
        });
    });

    /** A queued message in whatever state the case needs. Nothing here goes through the senders. */
    const queue = async (status: OutboxStatus, nextAttemptAt: Date) => {
        await dataSource.getRepository(OutboxMessage).save(
            dataSource.getRepository(OutboxMessage).create({
                to: 'ana@example.com',
                subject: 'Subiect',
                bodyText: 'Text',
                status,
                nextAttemptAt,
                dedupeKey: `test:${status}:${nextAttemptAt.toISOString()}:${Math.random()}`,
            }),
        );
    };

    const overview = async () => {
        const res = await request(app.getHttpServer()).get('/overview').set('Authorization', admin.auth).expect(200);
        return res.body.messagesNotDelivered as { failed: number; undeliverable: number; stuck: number; stuckAfterMinutes: number };
    };

    const minutesAgo = (minutes: number) => new Date(Date.now() - minutes * 60_000);

    it('reports nothing on a healthy queue, which is never an empty one', async () => {
        // A pending message that came due a moment ago is precisely the row a careless comparison
        // counts as stuck: flipping `<=` to `>=` in the query turns this test red.
        await queue(OutboxStatus.PENDING, minutesAgo(1));

        await expect(overview()).resolves.toEqual({ failed: 0, undeliverable: 0, stuck: 0, stuckAfterMinutes: STUCK_AFTER_MINUTES });
    });

    it('counts a message the provider gave up on, which the old tile read as zero', async () => {
        await queue(OutboxStatus.FAILED, minutesAgo(1));

        await expect(overview()).resolves.toMatchObject({ failed: 1, undeliverable: 0, stuck: 0 });
    });

    it('counts a message that had nowhere to go', async () => {
        await queue(OutboxStatus.UNDELIVERABLE, minutesAgo(1));

        await expect(overview()).resolves.toMatchObject({ failed: 0, undeliverable: 1, stuck: 0 });
    });

    it('counts a pending message nobody has claimed since it came due', async () => {
        await queue(OutboxStatus.PENDING, minutesAgo(STUCK_AFTER_MINUTES + 5));

        await expect(overview()).resolves.toMatchObject({ stuck: 1 });
    });

    it('leaves a message waiting out its backoff alone', async () => {
        // Due in the future: the dispatcher is not supposed to have taken it yet, and a tile that
        // called this stuck would be red on every healthy queue with a retry in it.
        await queue(OutboxStatus.PENDING, new Date(Date.now() + 10 * 60_000));

        await expect(overview()).resolves.toMatchObject({ stuck: 0 });
    });

    it('leaves a message that came due a moment ago alone', async () => {
        // One tick of slack is thirty seconds; this is a minute. Nothing structural has happened.
        await queue(OutboxStatus.PENDING, minutesAgo(1));

        await expect(overview()).resolves.toMatchObject({ stuck: 0 });
    });

    /**
     * A backend with no mail key claims every message and gives it back: the attempt is returned,
     * and `nextAttemptAt` moves two minutes on each pass. So the row is never past due, and the tile
     * said zero for three days of a queue that sent nothing (review of 25 September 2026) — which
     * is production after any deploy that loses the variable.
     */
    it('counts a message never handed to a provider a quarter hour after it was written', async () => {
        await queue(OutboxStatus.PENDING, new Date(Date.now() + 2 * 60_000));
        await dataSource.query(`UPDATE outbox SET "createdAt" = $1, attempts = 0 WHERE subject = 'Subiect'`, [minutesAgo(STUCK_AFTER_MINUTES + 5)]);

        await expect(overview()).resolves.toMatchObject({ stuck: 1 });
    });

    it('leaves alone an old message that has been tried and is waiting out its backoff', async () => {
        await queue(OutboxStatus.PENDING, new Date(Date.now() + 10 * 60_000));
        await dataSource.query(`UPDATE outbox SET "createdAt" = $1, attempts = 2 WHERE subject = 'Subiect'`, [minutesAgo(120)]);

        await expect(overview()).resolves.toMatchObject({ stuck: 0 });
    });

    it('does not count what already left', async () => {
        await queue(OutboxStatus.SENT, minutesAgo(120));

        await expect(overview()).resolves.toEqual({ failed: 0, undeliverable: 0, stuck: 0, stuckAfterMinutes: STUCK_AFTER_MINUTES });
    });

    it('adds the three up without double-counting any of them', async () => {
        await queue(OutboxStatus.FAILED, minutesAgo(120));
        await queue(OutboxStatus.FAILED, minutesAgo(120));
        await queue(OutboxStatus.UNDELIVERABLE, minutesAgo(120));
        await queue(OutboxStatus.PENDING, minutesAgo(120));
        await queue(OutboxStatus.SENT, minutesAgo(120));

        await expect(overview()).resolves.toMatchObject({ failed: 2, undeliverable: 1, stuck: 1 });
    });
});
