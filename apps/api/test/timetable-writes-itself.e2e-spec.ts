import { INestApplication } from '@nestjs/common';
import { DataSource } from 'typeorm';
import request from 'supertest';
import { App } from 'supertest/types';
import { createAdmin, createRoom, createTestApp, groupBody, TestUser, truncateAll } from './helpers';
import { schoolDay } from 'src/common/school-clock';
import { addDays, isoWeekday, parseIsoDate, toIsoDate } from 'src/modules/class-session/class-session.dates';

/** The coming classes are written when a group starts needing them; nobody presses anything (Paul, 31 December 2026). */
describe('The timetable writes itself (e2e)', () => {
    let app: INestApplication<App>;
    let dataSource: DataSource;
    let admin: TestUser;
    let roomId: number;

    /** The coming Mondays, `groupBody`'s weekday: the first at least a day away, so midnight changes nothing. */
    const tomorrow = addDays(parseIsoDate(schoolDay(new Date())), 1);
    const monday = (week: number) => toIsoDate(addDays(tomorrow, ((8 - isoWeekday(tomorrow)) % 7) + week * 7));

    beforeAll(async () => {
        ({ app, dataSource } = await createTestApp({ writesTimetable: true }));
    });

    afterAll(async () => {
        await app.close();
    });

    beforeEach(async () => {
        await truncateAll(dataSource);
        admin = await createAdmin(app, 'admin.orar');
        roomId = await createRoom(app, admin, { slug: 'orar-loc', name: 'Orar' });
    });

    const send = (method: 'post' | 'put' | 'delete', path: string, body: object = {}) =>
        request(app.getHttpServer())[method](path).set('Authorization', admin.auth).send(body);
    const createGroup = async (): Promise<number> => (await send('post', '/groups', groupBody(roomId)).expect(201)).body.id as number;
    const close = async (week: number): Promise<number> =>
        (await send('post', '/class-sessions/non-teaching', { name: 'Vacanță', startDate: monday(week), endDate: monday(week) }).expect(201)).body.period
            .id as number;
    const days = async (groupId: number): Promise<string[]> =>
        (await dataSource.query<{ date: string }[]>('SELECT "date"::text AS date FROM class_sessions WHERE group_id = $1 ORDER BY "date"', [groupId])).map(
            (row) => row.date,
        );

    it('writes a new group its coming classes, without the days the school is closed', async () => {
        await close(1);

        const written = await days(await createGroup());

        expect(written).toEqual(expect.arrayContaining([monday(0), monday(2), monday(6)]));
        expect(written).not.toContain(monday(1));
    });

    it('writes the classes of a group made active again', async () => {
        const groupId = await createGroup();
        await send('put', `/groups/${groupId}`, { isActive: false }).expect(200);
        await dataSource.query('DELETE FROM class_sessions');

        await send('put', `/groups/${groupId}`, { isActive: true }).expect(200);

        expect(await days(groupId)).toContain(monday(0));
    });

    it('writes the class a removed holiday had kept off the timetable, and counts only that one', async () => {
        const period = await close(1);
        const groupId = await createGroup();
        // Another gap, filled by the same pass: it is not what the holiday gave back.
        await dataSource.query('DELETE FROM class_sessions WHERE "date" = $1', [monday(3)]);

        const removed = await send('delete', `/class-sessions/non-teaching/${period}`).expect(200);

        expect(removed.body.restored).toBe(1);
        expect(await days(groupId)).toEqual(expect.arrayContaining([monday(1), monday(3)]));
    });
});
