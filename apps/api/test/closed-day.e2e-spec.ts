import { INestApplication } from '@nestjs/common';
import { DataSource } from 'typeorm';
import request from 'supertest';
import { App } from 'supertest/types';
import { ClosedDayJob } from 'src/modules/class-session/closed-day.job';
import { PushMessage, PushService } from 'src/modules/push/push.service';
import { createAdmin, createClassSession, createFamily, createRoom, createTestApp, enrolChild, groupBody, TestUser, truncateAll } from './helpers';

/** The notice about tomorrow's closed day, against the rows each way of closing a day leaves behind. */
describe('Closed-day notice (e2e)', () => {
    let app: INestApplication<App>;
    let dataSource: DataSource;
    let job: ClosedDayJob;
    let notify: jest.SpyInstance<Promise<number>, [PushMessage]>;
    let admin: TestUser;
    let profileId: number;
    let roomId: number;
    let groupId: number;

    /** A Monday, which is `groupBody`'s weekday. */
    const DAY = '2027-03-01';

    const post = (path: string, body: object) => request(app.getHttpServer()).post(path).set('Authorization', admin.auth).send(body).expect(201);
    const close = (body: object = {}) => post('/class-sessions/non-teaching', { name: 'Zi liberă', startDate: DAY, endDate: DAY, ...body });
    const groupWithChild = async (overrides: Record<string, unknown> = {}, room = roomId): Promise<number> => {
        const group = await post('/groups', groupBody(room, overrides));
        const child = await post('/children', { parentId: profileId, firstName: 'Maria', lastName: 'Pop', birthDate: '2015-05-05' });
        await enrolChild(app, admin, child.body.id as number, group.body.id as number, { startDate: '2026-01-05' });
        return group.body.id as number;
    };

    beforeAll(async () => {
        ({ app, dataSource } = await createTestApp());
        job = app.get(ClosedDayJob);
        notify = jest.spyOn(app.get(PushService), 'notifyOffice');
    });

    beforeEach(async () => {
        await truncateAll(dataSource);
        notify.mockReset().mockResolvedValue(1);
        admin = await createAdmin(app);
        profileId = (await createFamily(app, 'ana')).profileId;
        roomId = await createRoom(app, admin);
        groupId = await groupWithChild();
        // Writing a group may have put classes on its timetable; each test says itself what is there.
        await dataSource.query('DELETE FROM class_sessions');
    });

    afterAll(async () => {
        await app.close();
    });

    it('tells of a class the generator never wrote, once, and opens its move', async () => {
        await close();

        expect(await job.noticeFor(DAY)).toBe(1);
        expect(await job.noticeFor(DAY)).toBe(0);

        expect(notify).toHaveBeenCalledTimes(1);
        expect(notify.mock.calls[0][0]).toMatchObject({
            title: 'Scratch Începători: mâine nu se ține ora',
            url: `/admin/orar?zi=${DAY}&grupa=${groupId}`,
        });
        expect(await dataSource.query('SELECT "to" FROM outbox WHERE "dedupeKey" = $1', [`closed-day:${DAY}`])).toHaveLength(1);
    });

    it('tells of a class the calendar cancelled, in one message with the others', async () => {
        await groupWithChild({ name: 'Python Avansați', startTime: '18:00', endTime: '19:30' });
        await dataSource.query('DELETE FROM class_sessions');
        await createClassSession(dataSource, groupId, { date: DAY });
        await close();

        expect(await job.noticeFor(DAY)).toBe(2);
        expect(notify).toHaveBeenCalledTimes(1);
        expect(notify.mock.calls[0][0].body).toContain('Scratch Începători 16:00, Python Avansați 18:00');
    });

    it('is quiet on an open day, and in a holiday with optional classes', async () => {
        expect(await job.noticeFor(DAY)).toBe(0);
        await close({ classesOptional: true });
        expect(await job.noticeFor(DAY)).toBe(0);
        expect(notify).not.toHaveBeenCalled();
    });

    it.each(['never written', 'cancelled'])('is quiet about a class already put on another day (%s)', async (state) => {
        if (state === 'cancelled') {
            const id = await createClassSession(dataSource, groupId, { date: DAY });
            await dataSource.query('UPDATE class_sessions SET "scheduledFor" = date WHERE id = $1', [id]);
        }
        await close();
        await request(app.getHttpServer())
            .post('/class-sessions/reschedule')
            .set('Authorization', admin.auth)
            .send({ groupId, date: DAY, targetDate: '2027-03-03', reason: 'Zi liberă' })
            .expect(200);

        expect(await job.noticeFor(DAY)).toBe(0);
    });

    it('is quiet about a class the office called off, one put back on, and a group with no children', async () => {
        const id = await createClassSession(dataSource, groupId, { date: DAY, status: 'cancelled' });
        await post('/groups', groupBody(roomId, { name: 'Goală', startTime: '18:00', endTime: '19:30' }));
        await dataSource.query('DELETE FROM class_sessions WHERE id <> $1', [id]);
        await close();
        expect(await job.noticeFor(DAY)).toBe(0);

        await dataSource.query(`UPDATE class_sessions SET status = 'scheduled' WHERE id = $1`, [id]);
        expect(await job.noticeFor(DAY)).toBe(0);
    });

    it('is quiet about a class the calendar cancelled, put back on and then called off by the office', async () => {
        const id = await createClassSession(dataSource, groupId, { date: DAY });
        await close();
        const act = (path: string, body: object = {}) =>
            request(app.getHttpServer()).put(`/class-sessions/${id}/${path}`).set('Authorization', admin.auth).send(body).expect(200);
        await act('reinstate');
        await act('cancel', { reason: 'Profesor bolnav' });

        expect(await job.noticeFor(DAY)).toBe(0);
    });

    it('is quiet about the other address when only one is closed', async () => {
        const otherRoom = await createRoom(app, admin, { slug: 'alta', name: 'Alta' });
        const [{ location_id: locationId }] = await dataSource.query<{ location_id: number }[]>('SELECT location_id FROM rooms WHERE id = $1', [otherRoom]);
        await close({ locationId });
        expect(await job.noticeFor(DAY)).toBe(0);
    });
});
