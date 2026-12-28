import { INestApplication } from '@nestjs/common';
import { DataSource } from 'typeorm';
import request from 'supertest';
import { App } from 'supertest/types';
import { createClassSession, createTestApp, enrolInNewGroup, holdSessions, ownProfileId, promoteToAdmin, registerUser, TestUser, truncateAll } from './helpers';
import { AutoInvoicingService } from 'src/modules/invoice/auto-invoicing.service';
import { setIssuingClock } from 'src/modules/invoice/issuing-clock';
import { PushService, type PushMessage } from 'src/modules/push/push.service';

/**
 * The month's invoices with nobody pressing, against a real database.
 *
 * October 2027 has four Mondays and closes on Sunday the 31st: announced on 1 November, issued on
 * the 2nd. The rule for which morning does what is `auto-invoicing.rules.spec.ts`; here is the chain.
 */
describe('Automatic invoices (e2e)', () => {
    let app: INestApplication<App>;
    let dataSource: DataSource;
    let admin: TestUser;
    let parent: TestUser;
    let childId: number;
    let groupId: number;
    let automation: AutoInvoicingService;
    let pushed: PushMessage[];

    const MONDAYS = ['2027-10-04', '2027-10-11', '2027-10-18', '2027-10-25'];

    /** Ten in the morning at the school, and the clock every screen reads moved with it. */
    const morning = (day: string): Date => {
        const at = new Date(`${day}T08:00:00Z`);
        setIssuingClock(() => at);
        return at;
    };
    const run = (day: string) => automation.runFor(morning(day));
    const status = () => request(app.getHttpServer()).get('/invoices/automation').set('Authorization', admin.auth).expect(200);
    const turn = (enabled: boolean, body: Record<string, unknown> = {}, user = admin) =>
        request(app.getHttpServer())
            .put('/invoices/automation')
            .set('Authorization', user.auth)
            .send({ enabled, ...body });
    const invoices = () => dataSource.query<{ amount: string; day: string }[]>('SELECT amount, "dateIssued"::text AS day FROM invoices ORDER BY id');
    const officeMail = async () =>
        (await dataSource.query<{ subject: string }[]>(`SELECT subject FROM outbox WHERE subject LIKE '%acturile pe%' ORDER BY id`)).map((row) => row.subject);

    beforeAll(async () => {
        ({ app, dataSource } = await createTestApp());
        automation = app.get(AutoInvoicingService);
        jest.spyOn(app.get(PushService), 'notifyOffice').mockImplementation((message) => {
            pushed.push(message);
            return Promise.resolve(1);
        });
    });

    beforeEach(async () => {
        await truncateAll(dataSource);
        pushed = [];
        morning('2027-11-01');
        admin = await promoteToAdmin(app, dataSource, await registerUser(app, 'admin'));
        parent = await registerUser(app, 'ana');
        const child = await request(app.getHttpServer())
            .post('/children')
            .set('Authorization', parent.auth)
            .send({ parentId: await ownProfileId(app, parent), firstName: 'Mara', lastName: 'Test', birthDate: '2016-05-04' })
            .expect(201);
        childId = child.body.id as number;
        groupId = await enrolInNewGroup(app, admin, [childId], {}, { startDate: '2027-09-01' });
    });

    afterAll(async () => {
        await app.close();
    });

    it('does nothing until somebody turns it on', async () => {
        await holdSessions(app, dataSource, admin, groupId, [childId], MONDAYS);

        expect(await run('2027-11-01')).toBeNull();
        expect(await run('2027-11-02')).toBeNull();
        expect(await invoices()).toHaveLength(0);
        expect((await status()).body).toMatchObject({ enabled: false, month: '2027-10', state: 'ready', total: 350 });
    });

    it('issues the sum typed for a family, and asks about it the month after', async () => {
        const parentId = await ownProfileId(app, parent);
        const set = (monthIssued: string, amount: number, user = admin) =>
            request(app.getHttpServer()).put('/invoices/amounts').set('Authorization', user.auth).send({ monthIssued, parentId, amount });
        const sheet = async (month: string) =>
            (await request(app.getHttpServer()).get(`/invoices/worksheet?monthIssued=${month}`).set('Authorization', admin.auth).expect(200)).body.families[0];

        await holdSessions(app, dataSource, admin, groupId, [childId], MONDAYS);
        await turn(true, { withTaughtMonth: true }).expect(200);
        await run('2027-11-01');

        // Announced at 350, changed the same day: what leaves tomorrow is what the office typed.
        await set('2027-10', 300, parent).expect(403);
        await set('2027-10', 280.5).expect(200);
        await set('2027-10', 300).expect(200);
        expect(await sheet('2027-10')).toMatchObject({ amount: 300, customAmount: 300, calculatedAmount: 350 });
        expect(await run('2027-11-02')).toMatchObject({ step: 'issue', total: 300 });
        expect(await invoices()).toEqual([{ amount: '300.00', day: '2027-11-02' }]);
        expect((await set('2027-10', 200).expect(409)).body.code).toBe('MONTH_ALREADY_INVOICED');

        await holdSessions(app, dataSource, admin, groupId, [childId], ['2027-11-01', '2027-11-08']);
        expect(await sheet('2027-11')).toMatchObject({ amount: 175, customAmount: null, lastCustom: { amount: 300, month: '2027-10' } });
        pushed = [];
        await run('2027-12-06');
        expect(pushed.at(-1)?.body).toContain('1 familie avea altă sumă înțeleasă, iar luna asta nu e pusă.');

        await set('2027-11', 0).expect(200);
        await request(app.getHttpServer()).delete(`/invoices/amounts/2027-11/${parentId}`).set('Authorization', admin.auth).expect(200);
        expect(await sheet('2027-11')).toMatchObject({ amount: 175, customAmount: null });
        // A month nobody set does not lose what the family agreed.
        await holdSessions(app, dataSource, admin, groupId, [childId], ['2027-12-06']);
        expect(await sheet('2027-12')).toMatchObject({ customAmount: null, lastCustom: { amount: 300, month: '2027-10' } });
    });

    it('says what will leave on the first morning and issues it on the second, once', async () => {
        await holdSessions(app, dataSource, admin, groupId, [childId], MONDAYS);
        await turn(true, { withTaughtMonth: true }).expect(200);

        expect(await run('2027-11-01')).toMatchObject({ month: '2027-10', step: 'announce', families: 1, total: 350 });
        expect(await invoices()).toHaveLength(0);
        expect((await status()).body).toMatchObject({ state: 'announced', issuesOn: '2027-11-02' });
        // The process restarted at 10:05: told again would be noise, issued early would be wrong.
        expect(await run('2027-11-01')).toMatchObject({ step: 'announce' });
        expect(await officeMail()).toEqual(['Mâine pleacă facturile pe octombrie']);

        expect(await run('2027-11-02')).toMatchObject({ step: 'issue' });
        expect(await invoices()).toEqual([{ amount: '350.00', day: '2027-11-02' }]);

        expect(await run('2027-11-03')).toBeNull();
        expect(await invoices()).toHaveLength(1);
        expect((await status()).body).toMatchObject({ month: '2027-11', state: 'teaching' });
    });

    it('waits while a register is missing, and the notification opens that register', async () => {
        await holdSessions(app, dataSource, admin, groupId, [childId], MONDAYS.slice(0, 3));
        const missing = await createClassSession(dataSource, groupId, { date: MONDAYS[3] });
        await turn(true, { withTaughtMonth: true }).expect(200);

        expect(await run('2027-11-01')).toMatchObject({ step: 'hold', unmarked: 1 });
        expect(await run('2027-11-02')).toMatchObject({ step: 'hold', unmarked: 1 });
        expect(await invoices()).toHaveLength(0);
        expect(pushed.at(-1)?.url).toBe(`/admin/attendance/azi?zi=2027-10-25&ora=${missing}`);
        // The phone hears every morning; one mail a month says it.
        expect(await officeMail()).toEqual(['Facturile pe octombrie așteaptă prezențe']);

        await request(app.getHttpServer())
            .put(`/attendance/session/${missing}/child/${childId}`)
            .set('Authorization', admin.auth)
            .send({ present: false })
            .expect(200);
        // Whole again, it still gives the office its day.
        expect(await run('2027-11-03')).toMatchObject({ step: 'announce', total: 350 });
        expect(await run('2027-11-04')).toMatchObject({ step: 'issue' });
        expect(await invoices()).toHaveLength(1);
    });

    it('announces again when a month it had announced loses a register', async () => {
        const sessions = await holdSessions(app, dataSource, admin, groupId, [childId], MONDAYS);
        await turn(true, { withTaughtMonth: true }).expect(200);
        await run('2027-11-01');
        await dataSource.query('DELETE FROM attendances WHERE class_session_id = $1', [sessions[0]]);

        expect(await run('2027-11-02')).toMatchObject({ step: 'hold' });
        await request(app.getHttpServer())
            .put(`/attendance/session/${sessions[0]}/child/${childId}`)
            .set('Authorization', admin.auth)
            .send({ present: true })
            .expect(200);

        expect(await run('2027-11-03')).toMatchObject({ step: 'announce' });
        expect(await invoices()).toHaveLength(0);
    });

    it('leaves alone the month already taught unless it was asked for', async () => {
        await holdSessions(app, dataSource, admin, groupId, [childId], MONDAYS);
        await turn(true).expect(200);

        expect(await run('2027-11-01')).toBeNull();
        expect(await run('2027-11-02')).toBeNull();
        expect(await invoices()).toHaveLength(0);
        expect((await status()).body).toMatchObject({ enabled: true, month: '2027-11', state: 'teaching' });
    });

    it('stops when it is turned off, and starts over when it is turned back on', async () => {
        await holdSessions(app, dataSource, admin, groupId, [childId], MONDAYS);
        await turn(true, { withTaughtMonth: true }).expect(200);
        await run('2027-11-01');
        await turn(false).expect(200);
        expect(await run('2027-11-02')).toBeNull();

        await turn(true, { withTaughtMonth: true }).expect(200);
        expect(await run('2027-11-03')).toMatchObject({ step: 'announce' });
        const trail = await dataSource.query<unknown[]>(`SELECT id FROM audit_log WHERE entity_type = 'BillingSettings'`);
        expect(trail).toHaveLength(3);
    });

    // December 2026 and before were issued by hand in SmartBill.
    it('never touches a month from before the platform billed, even when asked for it', async () => {
        morning('2027-01-05');
        await dataSource.query(`UPDATE enrollments SET "startDate" = '2026-11-01'`);
        await holdSessions(app, dataSource, admin, groupId, [childId], ['2026-11-30', '2026-12-07', '2026-12-14']);
        expect((await status()).body).toMatchObject({ enabled: false, month: '2027-01', state: 'teaching' });
        await turn(true, { withTaughtMonth: true }).expect(200);

        expect(await run('2027-01-05')).toBeNull();
        expect(await run('2027-01-06')).toBeNull();
        expect(await invoices()).toHaveLength(0);
        expect((await status()).body).toMatchObject({ month: '2027-01', state: 'teaching', issuesOn: '2027-02-02' });
    });

    it('is the office’s to turn on', async () => {
        await turn(true, {}, parent).expect(403);
        await request(app.getHttpServer()).get('/invoices/automation').set('Authorization', parent.auth).expect(403);
    });
});
