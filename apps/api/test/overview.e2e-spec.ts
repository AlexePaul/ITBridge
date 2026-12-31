import { INestApplication } from '@nestjs/common';
import { DataSource } from 'typeorm';
import request from 'supertest';
import { App } from 'supertest/types';
import {
    createAdmin,
    createClassSession,
    createFamily,
    createTestApp,
    enrolInNewGroup,
    holdSessions,
    teachingMondays,
    TestFamily,
    TestUser,
    truncateAll,
} from './helpers';
import { OutboxService } from 'src/modules/mail/outbox.service';

/**
 * The overview — E21/S1, against a real database.
 *
 * What is worth proving here is not the arithmetic but the **agreement**: every number on this
 * screen has another screen that shows the same thing in more detail, and the two must not be able
 * to disagree. So each assertion below reads the overview and the endpoint it summarises, and
 * compares them.
 */
describe('Overview (e2e)', () => {
    let app: INestApplication<App>;
    let dataSource: DataSource;

    let admin: TestUser;
    let parent: TestFamily;
    let profileId: number;
    let groupId: number;
    let childId: number;

    const TODAY = new Date();
    const iso = (d: Date) => `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;

    beforeAll(async () => {
        ({ app, dataSource } = await createTestApp());
    });

    afterAll(async () => {
        await app.close();
    });

    beforeEach(async () => {
        await truncateAll(dataSource);
        admin = await createAdmin(app, 'admin.ansamblu');
        parent = await createFamily(app, 'parinte.ansamblu');
        profileId = parent.profileId;

        const child = await request(app.getHttpServer())
            .post('/children')
            .set('Authorization', admin.auth)
            .send({ firstName: 'Maria', lastName: 'Pop', birthDate: '2016-01-01', parentId: profileId })
            .expect(201);
        childId = child.body.id as number;
        groupId = await enrolInNewGroup(app, admin, [childId], {}, { startDate: '2026-01-01' });
    });

    const overview = () => request(app.getHttpServer()).get('/overview').set('Authorization', admin.auth);

    describe('today', () => {
        it('lists the classes of the day and says how many are marked', async () => {
            const session = await createClassSession(dataSource, groupId, { date: iso(TODAY) });

            const before = await overview().expect(200);
            expect(before.body.today).toMatchObject({ total: 1, marked: 0 });
            expect(before.body.today.sessions[0]).toMatchObject({ id: session, marked: false });

            await request(app.getHttpServer())
                .put(`/attendance/session/${session}/child/${childId}`)
                .set('Authorization', admin.auth)
                .send({ present: true })
                .expect(200);

            const after = await overview().expect(200);
            expect(after.body.today).toMatchObject({ total: 1, marked: 1 });
        });

        it('leaves out other days', async () => {
            await createClassSession(dataSource, groupId, { date: iso(new Date(Date.now() + 7 * 86400000)) });
            expect((await overview().expect(200)).body.today.total).toBe(0);
        });
    });

    describe('it agrees with the screens it summarises', () => {
        // QA of 26 September 2026: the dashboard had no leads tile. It counts the lists the office's
        // daily email is made of, asked of the lead module.
        it('counts the leads to call as the follow-up lists do', async () => {
            await request(app.getHttpServer())
                .post('/leads')
                .set('Authorization', admin.auth)
                .send({
                    parentName: 'Ioana Test',
                    parentEmail: 'ioana.lead@example.com',
                    childFirstName: 'Radu',
                    childLastName: 'Test',
                    childBirthDate: '2016-04-02',
                    source: 'phone',
                    nextActionAt: iso(TODAY),
                })
                .expect(201);

            const followUp = await request(app.getHttpServer()).get('/leads/follow-up').set('Authorization', admin.auth).expect(200);
            expect(followUp.body.due).toHaveLength(1);
            expect((await overview().expect(200)).body.leads).toEqual({ toCall: 1, undecided: 0, noSeats: 0 });
        });

        it('the arrears figure matches the arrears list, to the leu', async () => {
            await holdSessions(app, dataSource, admin, groupId, [childId], teachingMondays('2026-03').slice(0, 4));
            await request(app.getHttpServer())
                .post('/invoices/issue')
                .set('Authorization', admin.auth)
                .send({ monthIssued: '2026-03', dateIssued: '2026-03-01' })
                .expect(201);

            const list = await request(app.getHttpServer()).get('/invoices/arrears').set('Authorization', admin.auth).expect(200);
            const summary = (await overview().expect(200)).body.arrears;

            const listTotal = list.body.reduce((sum: number, row: { outstanding: number }) => sum + row.outstanding, 0);
            expect(summary.outstanding).toBe(listTotal);
            // Families, not invoices: one family with two unpaid months is one phone call.
            expect(summary.families).toBe(new Set(list.body.map((row: { parentId: number }) => row.parentId)).size);
        });

        it('counts a group as nearly full only when the seats say so, trials included', async () => {
            const empty = await overview().expect(200);
            expect(empty.body.groupsNearlyFull).toEqual([]);

            // Fill the group to its capacity of ten. Occupancy counts trials as seats (D7), so the
            // overview must see the same number the group screen does.
            for (let i = 0; i < 9; i++) {
                const extra = await createFamily(app, `familie${i}.ansamblu`);
                const extraProfile = extra.profileId;
                const kid = await request(app.getHttpServer())
                    .post('/children')
                    .set('Authorization', admin.auth)
                    .send({ firstName: `Copil${i}`, lastName: 'Test', birthDate: '2016-01-01', parentId: extraProfile })
                    .expect(201);
                await request(app.getHttpServer())
                    .post(`/children/${kid.body.id as number}/groups/${groupId}`)
                    .set('Authorization', admin.auth)
                    .expect(201);
            }

            const full = await overview().expect(200);
            expect(full.body.groupsNearlyFull).toHaveLength(1);
            expect(full.body.groupsNearlyFull[0]).toMatchObject({ groupId, free: 0, taken: 10 });
        });
    });

    describe('the queues that go stale', () => {
        // Only a backend that writes to families can fail to: held back on purpose, the tile counts nothing.
        beforeAll(() => {
            process.env.MAIL_OUTBOX_ENABLED = 'true';
        });

        afterAll(() => {
            process.env.MAIL_OUTBOX_ENABLED = 'false';
        });

        it('counts messages that had nowhere to go', async () => {
            // A family with no address: the message is written down with nowhere to go (E17/S5).
            const silent = await createFamily(app, 'fara.adresa.ansamblu', { email: undefined });
            await app.get(OutboxService).queueOrRecord({ email: null }, { subject: 'Factura lunii', bodyText: 'Text', profileId: silent.profileId });

            expect((await overview().expect(200)).body.messagesNotDelivered).toMatchObject({ undeliverable: 1 });
        });
    });
});
