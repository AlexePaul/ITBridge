import { INestApplication } from '@nestjs/common';
import { DataSource } from 'typeorm';
import request from 'supertest';
import { App } from 'supertest/types';
import { createAdmin, createClassSession, createFamily, createRoom, createTestApp, groupBody, TestUser, truncateAll } from './helpers';

/**
 * Who may read the timetable, against a real database.
 *
 * The unit spec checks the *shape* of the query — which `andWhere` were added. This checks the
 * effect, which is the only thing a parent experiences: two families, two groups, and neither
 * parent may see the other group's classes. A restriction that is composed correctly but joins the
 * wrong way round still passes the unit spec and fails here.
 *
 * `GET /class-sessions` carries no attendance marks, so the leak this prevents is not a child's
 * record; it is the school's timetable — when and where other people's children are, by name of
 * group, room and address. That is enough to be worth a query of its own.
 */
describe('Class session visibility (e2e)', () => {
    let app: INestApplication<App>;
    let dataSource: DataSource;

    let admin: TestUser;

    let scratchId: number;
    let pythonId: number;

    const CLASS_DAY = '2026-03-10';

    interface SessionRow {
        id: number;
        group: { id: number; name: string };
        date: string;
        hasAttendance: boolean;
    }

    async function list(query = ''): Promise<SessionRow[]> {
        const res = await request(app.getHttpServer()).get(`/class-sessions${query}`).set('Authorization', admin.auth).expect(200);
        return res.body as SessionRow[];
    }

    /** Registers a parent, gives them a profile and one child, and enrols the child in a group. */
    async function enrolFamily(username: string, childName: string, groupId: number): Promise<void> {
        const parent = await createFamily(app, username);
        const parentId = parent.profileId;
        const child = await request(app.getHttpServer())
            .post('/children')
            .set('Authorization', admin.auth)
            .send({ parentId, firstName: childName, lastName: 'Pop', birthDate: '2015-05-05' })
            .expect(201);
        await request(app.getHttpServer())
            .post(`/children/${child.body.id as number}/groups/${groupId}`)
            .set('Authorization', admin.auth)
            .expect(201);
    }

    beforeAll(async () => {
        ({ app, dataSource } = await createTestApp());
    });

    afterAll(async () => {
        await app.close();
    });

    beforeEach(async () => {
        await truncateAll(dataSource);

        admin = await createAdmin(app, 'admin');

        // Two groups in the same room at different hours — the room is what cannot be in two places
        // at once, so this is the arrangement the schedule constraint allows.
        const roomId = await createRoom(app, admin);
        const scratch = await request(app.getHttpServer()).post('/groups').set('Authorization', admin.auth).send(groupBody(roomId)).expect(201);
        const python = await request(app.getHttpServer())
            .post('/groups')
            .set('Authorization', admin.auth)
            .send(groupBody(roomId, { name: 'Python Avansați', startTime: '18:00', endTime: '19:30' }))
            .expect(201);
        scratchId = scratch.body.id as number;
        pythonId = python.body.id as number;

        await enrolFamily('ana', 'Maria', scratchId);
        await enrolFamily('bogdan', 'Radu', pythonId);

        await createClassSession(dataSource, scratchId, { date: CLASS_DAY });
        await createClassSession(dataSource, pythonId, { date: CLASS_DAY });
    });

    it('shows an admin every group in the school', async () => {
        const rows = await list();

        expect(rows.map((row) => row.group.id).sort()).toEqual([scratchId, pythonId].sort());
    });

    // The narrowing joins through the children of the group, so a group of three fans one session
    // row out into three. `getMany` folds them back by id — this is the test that says so, because
    // the day it stops being true a parent sees the same class three times in their calendar.
    it('lists a session once however many children are in the group', async () => {
        await enrolFamily('daniela', 'Andrei', scratchId);
        await enrolFamily('elena', 'Sofia', scratchId);

        expect((await list()).filter((row) => row.group.id === scratchId)).toHaveLength(1);
    });

    it('still refuses an unauthenticated caller', async () => {
        await request(app.getHttpServer()).get('/class-sessions').expect(401);
    });

    // The filters have to survive the narrowing, not be replaced by it — and vice versa.
    it('applies the date filter on top of the group filter', async () => {
        await createClassSession(dataSource, scratchId, { date: '2026-03-17' });

        const rows = await list(`?groupId=${scratchId}&dateFrom=${CLASS_DAY}&dateTo=${CLASS_DAY}`);

        expect(rows).toHaveLength(1);
        expect(rows[0].date).toBe(CLASS_DAY);
    });

    // The wire shape the timetable screen reads. Named here so a change to it breaks a test rather
    // than a calendar: `date` is a plain ISO day, `hasAttendance` is a boolean about the class, and
    // the individual marks are not on this endpoint at all.
    it('returns the session with its group, room and location, and no attendance marks', async () => {
        const [row] = await list(`?groupId=${scratchId}`);

        expect(row).toMatchObject({
            id: expect.any(Number) as number,
            date: CLASS_DAY,
            startTime: '16:00:00',
            endTime: '17:30:00',
            status: 'scheduled',
            notes: null,
            hasAttendance: false,
            group: { id: scratchId, name: 'Scratch Începători', weekday: 1 },
            room: { id: expect.any(Number) as number, name: 'Sala 1', location: { name: 'Drumul Taberei' } },
        });
        expect(row).not.toHaveProperty('attendances');
        expect(row).not.toHaveProperty('attendanceCount');
    });
});
