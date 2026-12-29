import { INestApplication } from '@nestjs/common';
import { DataSource } from 'typeorm';
import request from 'supertest';
import { App } from 'supertest/types';
import { LateRegisterJob } from 'src/modules/class-session/late-register.job';
import { UnmarkedAttendanceJob } from 'src/modules/class-session/unmarked-attendance.job';
import { PushService } from 'src/modules/push/push.service';
import { createAdmin, createClassSession, createFamily, createRoom, createTestApp, enrolChild, groupBody, TestUser, truncateAll } from './helpers';

/** Teacher accounts, a teacher on each group, and somebody else for one class. */
describe('Teachers (e2e)', () => {
    let app: INestApplication<App>;
    let dataSource: DataSource;
    let admin: TestUser;
    let teacher: { id: number; auth: string; refreshToken: string };
    let roomId: number;
    let deliver: jest.SpyInstance;

    const http = () => request(app.getHttpServer());
    const signIn = (username: string, password: string) => http().post('/auth/login').send({ username, password });
    const NEW = { name: 'Ana', username: 'ana', password: 'parola-lunga-1' };

    async function openTeacher(body = NEW) {
        const created = await http().post('/users').set('Authorization', admin.auth).send(body).expect(201);
        const login = await signIn(body.username, body.password).expect(200);
        const { accessToken, refreshToken } = login.body as { accessToken: string; refreshToken: string };
        return { id: created.body.id as number, auth: `Bearer ${accessToken}`, refreshToken };
    }
    const newGroup = async (overrides: Record<string, unknown> = {}) =>
        (await http().post('/groups').set('Authorization', admin.auth).send(groupBody(roomId, overrides)).expect(201)).body as { id: number };
    const phone = (auth: string, name: string) =>
        http()
            .post('/push/subscribe')
            .set('Authorization', auth)
            .send({ endpoint: `https://fcm.googleapis.com/fcm/send/${name}`, keys: { p256dh: 'p', auth: 'a' } })
            .expect(204);
    /** Which phones rang, and with what tag. */
    const rang = () =>
        deliver.mock.calls
            .map(([row, payload]: [{ endpoint: string }, string]) => [row.endpoint.split('/').pop(), (JSON.parse(payload) as { title: string }).title])
            .sort();

    beforeAll(async () => {
        ({ app, dataSource } = await createTestApp());
        deliver = jest.spyOn(app.get(PushService), 'deliver');
    });
    afterAll(async () => {
        await app.close();
    });
    beforeEach(async () => {
        await truncateAll(dataSource);
        deliver.mockReset().mockResolvedValue(undefined);
        admin = await createAdmin(app, 'paul');
        teacher = await openTeacher();
        roomId = await createRoom(app, admin);
    });

    describe('the accounts', () => {
        it('opens any number of them, and never sends a hash back', async () => {
            await openTeacher({ name: 'Ion', username: 'ion', password: 'parola-lunga-2' });

            const list = await http().get('/users').set('Authorization', teacher.auth).expect(200);
            expect((list.body as { username: string; role: string }[]).map((row) => [row.username, row.role])).toEqual([
                ['paul', 'ADMIN'],
                ['ana', 'TEACHER'],
                ['ion', 'TEACHER'],
            ]);
            expect(JSON.stringify(list.body)).not.toContain('passwordHash');
        });

        it('refuses a username already taken, whatever its case, and a short password', async () => {
            const taken = await http()
                .post('/users')
                .set('Authorization', admin.auth)
                .send({ ...NEW, username: 'ANA' })
                .expect(409);
            expect(taken.body).toMatchObject({ code: 'USERNAME_TAKEN' });
            await http().post('/users').set('Authorization', admin.auth).send({ name: 'Ion', username: 'ion', password: 'scurta' }).expect(400);
        });

        it('lets a teacher do what an admin does, except touch the accounts', async () => {
            await http().get('/invoices').set('Authorization', teacher.auth).expect(200);
            await http().post('/groups').set('Authorization', teacher.auth).send(groupBody(roomId)).expect(201);

            await http()
                .post('/users')
                .set('Authorization', teacher.auth)
                .send({ ...NEW, username: 'x' })
                .expect(403);
            await http().put(`/users/${teacher.id}`).set('Authorization', teacher.auth).send({ name: 'X' }).expect(403);
            await http().delete(`/users/${teacher.id}`).set('Authorization', teacher.auth).expect(403);
        });

        it('sets a new password, which signs the old sessions out', async () => {
            await http().put(`/users/${teacher.id}`).set('Authorization', admin.auth).send({ password: 'alta-parola-lunga' }).expect(200);

            await signIn('ana', NEW.password).expect(401);
            await signIn('ana', 'alta-parola-lunga').expect(200);
            await http().post('/auth/refresh').send({ refreshToken: teacher.refreshToken }).expect(401);
        });

        it('names the admin, and neither closes nor re-keys an admin account', async () => {
            const at = `/users/${admin.userId}`;
            await http().put(at).set('Authorization', admin.auth).send({ name: 'Paul' }).expect(200);
            const me = await http().get('/auth/me').set('Authorization', admin.auth).expect(200);
            expect(me.body).toMatchObject({ name: 'Paul', role: 'ADMIN' });

            await http().put(at).set('Authorization', admin.auth).send({ password: 'alta-parola-lunga' }).expect(409);
            await http().delete(at).set('Authorization', admin.auth).expect(409);
        });

        it('changes the name somebody signs in with, the admin included, and keeps it one of a kind', async () => {
            const rename = (id: number, username: string) => http().put(`/users/${id}`).set('Authorization', admin.auth).send({ username });

            expect((await rename(admin.userId, 'ANA').expect(409)).body).toMatchObject({ code: 'USERNAME_TAKEN' });
            await rename(admin.userId, 'cu spatiu').expect(400);
            await rename(teacher.id, 'Ana').expect(200);
            await rename(admin.userId, 'paul').expect(200);
            // Still signed in, and the old name opens nothing.
            await http().get('/auth/me').set('Authorization', admin.auth).expect(200);
            await signIn('ana', NEW.password).expect(200);
            await signIn('paul', 'gresita-gresita').expect(401);
        });

        it('leaves the group and the class standing when the account is closed, and a trail without values', async () => {
            const group = await newGroup({ teacherId: teacher.id });
            const session = await createClassSession(dataSource, (await newGroup({ teacherId: admin.userId, startTime: '18:00', endTime: '19:00' })).id);
            await http().put(`/class-sessions/${session}/teacher`).set('Authorization', admin.auth).send({ teacherId: teacher.id }).expect(200);

            await http().delete(`/users/${teacher.id}`).set('Authorization', admin.auth).expect(204);

            const left = await http().get(`/groups/${group.id}`).set('Authorization', admin.auth).expect(200);
            expect(left.body).toMatchObject({ teacher: null });
            const [row] = await dataSource.query<{ substitute_id: number | null }[]>('SELECT substitute_id FROM class_sessions WHERE id = $1', [session]);
            expect(row.substitute_id).toBeNull();
            await signIn('ana', NEW.password).expect(401);

            const trail = await dataSource.query<{ action: string }[]>(`SELECT * FROM audit_log WHERE "entity_type" = 'User' ORDER BY id`);
            expect(trail.map((entry) => entry.action)).toEqual(['CREATED', 'DELETED']);
            expect(JSON.stringify(trail)).not.toContain('Ana');
        });
    });

    describe('who teaches', () => {
        it('is kept on the group, changed alone, and left alone by an edit about something else', async () => {
            const group = await newGroup({ teacherId: teacher.id });
            const edit = (body: object) => http().put(`/groups/${group.id}`).set('Authorization', admin.auth).send(body);

            expect((await edit({ name: 'Scratch 2' }).expect(200)).body).toMatchObject({ name: 'Scratch 2', teacher: { id: teacher.id, name: 'Ana' } });
            expect((await edit({ teacherId: admin.userId }).expect(200)).body).toMatchObject({ teacher: { id: admin.userId } });
            expect((await edit({ teacherId: null }).expect(200)).body).toMatchObject({ teacher: null });
            await edit({ teacherId: 999 }).expect(404);
        });

        it('leaves the classes already held with whoever held them when the group changes hands', async () => {
            const group = await newGroup({ teacherId: admin.userId });
            const past = await createClassSession(dataSource, group.id, { date: '2026-03-09' });
            const ahead = await createClassSession(dataSource, group.id, { date: '2126-03-11' });
            const other = await createClassSession(dataSource, group.id, { date: '2126-03-18' });
            await http().put(`/class-sessions/${ahead}/teacher`).set('Authorization', admin.auth).send({ teacherId: teacher.id }).expect(200);

            await http().put(`/groups/${group.id}`).set('Authorization', teacher.auth).send({ teacherId: teacher.id }).expect(200);

            const rows = await dataSource.query<{ id: number; substitute_id: number | null }[]>('SELECT id, substitute_id FROM class_sessions ORDER BY id');
            expect(rows.map((row) => [row.id, row.substitute_id])).toEqual([
                [past, admin.userId],
                [ahead, null],
                [other, null],
            ]);
        });

        it('can be somebody else for one class, and only that one', async () => {
            const group = await newGroup({ teacherId: teacher.id });
            const first = await createClassSession(dataSource, group.id, { date: '2026-03-09' });
            const second = await createClassSession(dataSource, group.id, { date: '2026-03-16' });
            const take = (teacherId: number | null) => http().put(`/class-sessions/${first}/teacher`).set('Authorization', teacher.auth).send({ teacherId });
            const substitutes = async () => {
                const list = await http().get('/class-sessions?dateFrom=2026-03-01&dateTo=2026-03-31').set('Authorization', teacher.auth).expect(200);
                return (list.body as { id: number; substitute: { id: number } | null }[]).map((row) => [row.id, row.substitute?.id ?? null]);
            };

            await take(admin.userId).expect(200);
            expect(await substitutes()).toEqual([
                [first, admin.userId],
                [second, null],
            ]);

            // Naming the group's own teacher is giving the class back.
            await take(teacher.id).expect(200);
            expect(await substitutes()).toEqual([
                [first, null],
                [second, null],
            ]);
            await take(999).expect(404);
            await http().put(`/class-sessions/${first}/teacher`).set('Authorization', teacher.auth).send({}).expect(400);
        });
    });

    describe('the reminders', () => {
        const DAY = '2026-03-10';
        const AT_16_01 = new Date('2026-03-10T14:01:00Z');
        let hers: number;

        async function groupWithAChild(name: string, startTime: string, endTime: string, teacherId: number | null) {
            const group = await newGroup({ name, startTime, endTime, teacherId });
            const family = await createFamily(app, `familia-${startTime.slice(0, 2)}`);
            const child = await http()
                .post('/children')
                .set('Authorization', admin.auth)
                .send({ parentId: family.profileId, firstName: 'Maria', lastName: 'Pop', birthDate: '2015-05-05' })
                .expect(201);
            await enrolChild(app, admin, child.body.id as number, group.id);
            await dataSource.query('UPDATE enrollments SET "startDate" = $1', ['2026-01-01']);
            return createClassSession(dataSource, group.id, { date: DAY });
        }

        beforeEach(async () => {
            hers = await groupWithAChild('Scratch', '16:00', '17:30', teacher.id);
            await phone(admin.auth, 'paul');
            await phone(teacher.auth, 'ana');
            deliver.mockClear();
        });
        const start = () => {
            // The job remembers what it said for the day it runs in; each test is a day of its own.
            const job: unknown = app.get(LateRegisterJob);
            (job as { reminded: { clear(): void } }).reminded.clear();
            return app.get(LateRegisterJob).remindAtStart(AT_16_01);
        };

        it('ring for the teacher of the group, or for whoever takes the class that day', async () => {
            await start();
            expect(rang()).toEqual([['ana', 'Scratch: a început ora']]);

            deliver.mockClear();
            await http().put(`/class-sessions/${hers}/teacher`).set('Authorization', admin.auth).send({ teacherId: admin.userId }).expect(200);
            await start();
            expect(rang()).toEqual([['paul', 'Scratch: a început ora']]);
        });

        it('ring for everybody when the teacher has no phone, or there is no teacher', async () => {
            await dataSource.query('DELETE FROM push_subscriptions WHERE user_id = $1', [teacher.id]);
            await start();
            expect(rang().map(([who]) => who)).toEqual(['paul']);

            await phone(teacher.auth, 'ana');
            await dataSource.query('UPDATE groups SET teacher_id = NULL');
            deliver.mockClear();
            await start();
            expect(rang().map(([who]) => who)).toEqual(['ana', 'paul']);
        });

        it("leave what is only the admin's to the admin", async () => {
            await app.get(PushService).notifyAdmins({ title: 'Mâine nu se ține ora', body: '', url: '/admin/orar', tag: 'x' });
            expect(rang()).toEqual([['paul', 'Mâine nu se ține ora']]);
        });

        it('split what is left from yesterday, each phone its own classes', async () => {
            await groupWithAChild('Python', '18:00', '19:30', admin.userId);
            await app.get(UnmarkedAttendanceJob).reportFor(DAY);
            expect(rang()).toEqual([
                ['ana', 'Scratch: prezența de ieri lipsește'],
                ['paul', 'Python: prezența de ieri lipsește'],
            ]);
        });
    });
});
