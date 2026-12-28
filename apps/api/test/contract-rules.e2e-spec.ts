import { INestApplication } from '@nestjs/common';
import { DataSource } from 'typeorm';
import request from 'supertest';
import { App } from 'supertest/types';
import {
    createClassSession,
    createRoom,
    createTestApp,
    enrolChild,
    enrolInNewGroup,
    groupBody,
    ownProfileId,
    promoteToAdmin,
    registerUser,
    TestUser,
    truncateAll,
} from './helpers';

/**
 * What the enrolment contract says a family pays, walked through the screens' own requests.
 *
 * Every scheduled class of a school week is paid, present or not. Classes in a school holiday are
 * optional, and only the ones a child came to are paid. A class the school calls off is not paid.
 */
describe('The contract, as a month of invoices (e2e)', () => {
    let app: INestApplication<App>;
    let dataSource: DataSource;
    let admin: TestUser;
    let parentId: number;
    let mara: number;
    let groupId: number;

    /** December 2027, taught: Mondays 6, 13, 20 and 27, the last two in the winter holiday. */
    const [SCHOOL_1, SCHOOL_2, HOLIDAY_1, HOLIDAY_2] = ['2027-12-06', '2027-12-13', '2027-12-20', '2027-12-27'];

    const api = (method: 'get' | 'post' | 'put' | 'delete', path: string, body?: object) => {
        const call = request(app.getHttpServer())[method](path).set('Authorization', admin.auth);
        return body ? call.send(body) : call;
    };
    const mark = (sessionId: number, childId: number, present: boolean) =>
        api('put', `/attendance/session/${sessionId}/child/${childId}`, { present }).expect(200);
    const holiday = (body: object = {}) =>
        api('post', '/class-sessions/non-teaching', {
            name: 'Vacanța de iarnă',
            startDate: '2027-12-20',
            endDate: '2028-01-02',
            classesOptional: true,
            ...body,
        });
    const isVacation = async (id: number) =>
        (await dataSource.query<{ isVacation: boolean }[]>('SELECT "isVacation" FROM class_sessions WHERE id = $1', [id]))[0].isVacation;
    const statusOf = async (id: number) => (await dataSource.query<{ status: string }[]>('SELECT status FROM class_sessions WHERE id = $1', [id]))[0].status;
    const worksheet = async () => (await api('get', '/invoices/worksheet?monthIssued=2027-12').expect(200)).body;

    const makeChild = async (firstName: string): Promise<number> =>
        (await api('post', '/children', { parentId, firstName, lastName: 'Test', birthDate: '2016-05-04' }).expect(201)).body.id as number;

    beforeAll(async () => {
        ({ app, dataSource } = await createTestApp());
    });

    beforeEach(async () => {
        await truncateAll(dataSource);
        admin = await promoteToAdmin(app, dataSource, await registerUser(app, 'admin'));
        parentId = await ownProfileId(app, await registerUser(app, 'ana'));
        mara = await makeChild('Mara');
        groupId = await enrolInNewGroup(app, admin, [mara], {}, { startDate: '2027-11-01' });
    });

    afterAll(async () => {
        await app.close();
    });

    it('school weeks are paid whether the child came or not; holiday weeks only when they came', async () => {
        const [first, second, third, fourth] = await Promise.all(
            [SCHOOL_1, SCHOOL_2, HOLIDAY_1, HOLIDAY_2].map((date) => createClassSession(dataSource, groupId, { date })),
        );
        expect((await holiday().expect(201)).body).toMatchObject({ cancelled: 0, optional: 2 });
        await mark(first, mara, true);
        await mark(second, mara, false);
        await mark(third, mara, true);
        await mark(fourth, mara, false);

        const sheet = await worksheet();
        expect(sheet.unmarked).toEqual([]);
        // Two school weeks and one holiday class, at 87.50.
        expect(sheet.families[0].amount).toBe(262.5);
    });

    it('a class the school calls off is not paid', async () => {
        const first = await createClassSession(dataSource, groupId, { date: SCHOOL_1 });
        const second = await createClassSession(dataSource, groupId, { date: SCHOOL_2 });
        await mark(first, mara, true);
        await api('put', `/class-sessions/${second}/cancel`, { reason: 'Profesorul e bolnav' }).expect(200);

        const sheet = await worksheet();
        expect(sheet.unmarked).toEqual([]);
        expect(sheet.families[0].amount).toBe(87.5);
    });

    it('a holiday class made up in another group the same week is paid once', async () => {
        const otherRoom = await createRoom(app, admin, { slug: 'a-doua', name: 'A doua' });
        const other = (await api('post', '/groups', groupBody(otherRoom, { name: 'Python', weekday: 3 })).expect(201)).body.id as number;
        await holiday().expect(201);
        const own = await createClassSession(dataSource, groupId, { date: HOLIDAY_1 });
        const elsewhere = await createClassSession(dataSource, other, { date: '2027-12-22' });
        await dataSource.query('UPDATE class_sessions SET "isVacation" = true');
        await mark(own, mara, false);
        await mark(elsewhere, mara, true);

        expect((await worksheet()).families[0].amount).toBe(87.5);
    });

    it('a holiday register counts as missing until every child is on it', async () => {
        const tudor = await makeChild('Tudor');
        await enrolChild(app, admin, tudor, groupId, { startDate: '2027-11-01' });
        const session = await createClassSession(dataSource, groupId, { date: HOLIDAY_1 });
        await holiday().expect(201);
        await mark(session, mara, true);

        expect((await worksheet()).unmarked).toHaveLength(1);
        await mark(session, tudor, false);
        expect((await worksheet()).unmarked).toEqual([]);
    });

    describe('the holiday follows the class', () => {
        it('onto a class moved into it, and off a class moved out of it', async () => {
            const outside = await createClassSession(dataSource, groupId, { date: SCHOOL_2 });
            const inside = await createClassSession(dataSource, groupId, { date: HOLIDAY_1 });
            await holiday().expect(201);

            await api('put', `/class-sessions/${outside}/move`, { date: '2027-12-21', reason: 'Mutată' }).expect(200);
            await api('put', `/class-sessions/${inside}/move`, { date: '2027-12-17', reason: 'Mutată' }).expect(200);

            expect(await isVacation(outside)).toBe(true);
            expect(await isVacation(inside)).toBe(false);
        });

        it('goes when the holiday is deleted, except where another one still covers the day', async () => {
            const first = await createClassSession(dataSource, groupId, { date: HOLIDAY_1 });
            const second = await createClassSession(dataSource, groupId, { date: HOLIDAY_2 });
            const typed = await holiday().expect(201);
            const locationId = (await dataSource.query<{ id: number }[]>('SELECT id FROM locations'))[0].id;
            await holiday({ name: 'Doar aici', startDate: '2027-12-27', endDate: '2027-12-31', locationId }).expect(201);

            await api('delete', `/class-sessions/non-teaching/${typed.body.period.id as number}`).expect(200);

            expect(await isVacation(first)).toBe(false);
            expect(await isVacation(second)).toBe(true);
        });

        it('a closed day may sit inside an optional holiday, and closed wins', async () => {
            await holiday().expect(201);
            const session = await createClassSession(dataSource, groupId, { date: HOLIDAY_1 });
            await holiday({ name: 'Închis', startDate: HOLIDAY_1, endDate: HOLIDAY_1, classesOptional: false }).expect(201);
            expect(await statusOf(session)).toBe('cancelled');

            const again = await holiday({ name: 'Altă vacanță', startDate: '2027-12-30', endDate: '2028-01-05' }).expect(409);
            expect(again.body.code).toBe('PERIOD_OVERLAPS');
        });

        it('a class two closed periods cover comes back when the second goes too', async () => {
            const locationId = (await dataSource.query<{ id: number }[]>('SELECT id FROM locations'))[0].id;
            const session = await createClassSession(dataSource, groupId, { date: HOLIDAY_1 });
            const closed = { startDate: HOLIDAY_1, endDate: HOLIDAY_1, classesOptional: false };
            const school = await holiday({ ...closed, name: 'Toată școala' }).expect(201);
            const here = await holiday({ ...closed, name: 'Doar aici', locationId }).expect(201);

            await api('delete', `/class-sessions/non-teaching/${school.body.period.id as number}`).expect(200);
            expect(await statusOf(session)).toBe('cancelled');
            await api('delete', `/class-sessions/non-teaching/${here.body.period.id as number}`).expect(200);
            expect(await statusOf(session)).toBe('scheduled');
        });

        it('a class at the hour the group no longer keeps stays off', async () => {
            const session = await createClassSession(dataSource, groupId, { date: HOLIDAY_1 });
            const typed = await holiday({ startDate: HOLIDAY_1, endDate: HOLIDAY_1, classesOptional: false }).expect(201);
            await dataSource.query(`UPDATE groups SET "startTime" = '19:00', "endTime" = '20:30' WHERE id = $1`, [groupId]);

            const removed = await api('delete', `/class-sessions/non-teaching/${typed.body.period.id as number}`).expect(200);
            expect(removed.body.restored).toBe(0);
            expect(await statusOf(session)).toBe('cancelled');
        });
    });

    it('today’s screen names a register begun and not finished', async () => {
        const tudor = await makeChild('Tudor');
        const yesterday = new Date(Date.now() - 24 * 60 * 60 * 1000).toLocaleDateString('en-CA', { timeZone: 'Europe/Bucharest' });
        await dataSource.query(`UPDATE enrollments SET "startDate" = '2020-01-06'`);
        await enrolChild(app, admin, tudor, groupId, { startDate: '2020-01-06' });
        const session = await createClassSession(dataSource, groupId, { date: yesterday });
        await mark(session, mara, true);

        const before = (await api('get', '/overview').expect(200)).body;
        expect(before.unfinishedRegisters).toEqual([expect.objectContaining({ sessionId: session, date: yesterday })]);

        await mark(session, tudor, false);
        expect((await api('get', '/overview').expect(200)).body.unfinishedRegisters).toEqual([]);
    });

    it('the invoice is on one parent’s name and the message goes to the other', async () => {
        await api('put', `/profiles/${parentId}`, {
            secondFirstName: 'Radu',
            secondPhone: '0722 000 333',
            secondEmail: 'radu@example.com',
            messagesToSecond: true,
        }).expect(200);
        await createClassSession(dataSource, groupId, { date: SCHOOL_1 });
        await dataSource.query('UPDATE profiles SET phone = $1 WHERE id = $2', ['+40722000444', parentId]);
        const session = (await dataSource.query<{ id: number }[]>('SELECT id FROM class_sessions'))[0].id;
        await mark(session, mara, true);
        await api('post', '/invoices/issue', { monthIssued: '2027-12', dateIssued: '2028-01-03' }).expect(201);

        const [mail] = await dataSource.query<{ recipient: string; bodyText: string }[]>(
            `SELECT "to" AS recipient, "bodyText" FROM outbox WHERE "dedupeKey" LIKE 'invoice-issued:%'`,
        );
        expect(mail.recipient).toBe('radu@example.com');
        expect(mail.bodyText).toContain('Radu');
        const [owed] = (await api('get', '/invoices/arrears').expect(200)).body as object[];
        expect(owed).toMatchObject({ contactName: 'Radu', email: 'radu@example.com', phone: '+40722000333' });
    });

    it('the office can take a number and an address off a family', async () => {
        const created = await api('post', '/profiles', { firstName: 'Ioana', lastName: 'Marin', phone: '0722000111', email: null }).expect(201);
        const saved = await api('put', `/profiles/${created.body.id as number}`, { phone: null, email: null, address: null }).expect(200);
        expect(saved.body).toMatchObject({ phone: null, email: null, address: null });
    });

    it('a family keeps both parents, and the second can be taken off again', async () => {
        const created = await api('post', '/profiles', {
            firstName: 'Ioana',
            lastName: 'Marin',
            phone: '0722000111',
            relation: 'mother',
            secondFirstName: 'Mihai',
            secondPhone: '0722 000 222',
            secondRelation: 'father',
        }).expect(201);
        const id = created.body.id as number;
        const read = async () => ((await api('get', '/profiles').expect(200)).body as { id: number }[]).find((row) => row.id === id);
        expect(await read()).toMatchObject({ relation: 'mother', secondFirstName: 'Mihai', secondPhone: '+40722000222', secondRelation: 'father' });

        await api('put', `/profiles/${id}`, { secondFirstName: null, secondPhone: null, secondRelation: null }).expect(200);
        expect(await read()).toMatchObject({ relation: 'mother', secondFirstName: null, secondPhone: null, secondRelation: null });
    });
});
