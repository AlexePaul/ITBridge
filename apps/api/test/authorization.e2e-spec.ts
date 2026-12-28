import { INestApplication } from '@nestjs/common';
import { DataSource } from 'typeorm';
import request from 'supertest';
import { App } from 'supertest/types';
import {
    createAdmin,
    createClassSession,
    createFamily,
    createRoom,
    createTestApp,
    enrolInNewGroup,
    groupBody,
    TestFamily,
    TestUser,
    truncateAll,
} from './helpers';

/** Who gets through the door, over HTTP: nobody without a token, an office account everywhere. */
describe('Authorization (e2e)', () => {
    let app: INestApplication<App>;
    let dataSource: DataSource;

    let admin: TestUser;
    let ana: TestFamily;
    let bogdan: TestFamily;
    let anaProfileId: number;
    let bogdanProfileId: number;
    let mariaId: number;
    let raduId: number;

    beforeAll(async () => {
        ({ app, dataSource } = await createTestApp());
    });

    afterAll(async () => {
        await app.close();
    });

    beforeEach(async () => {
        await truncateAll(dataSource);

        admin = await createAdmin(app, 'admin');
        ana = await createFamily(app, 'ana');
        bogdan = await createFamily(app, 'bogdan');

        anaProfileId = ana.profileId;
        bogdanProfileId = bogdan.profileId;

        mariaId = await createChild(anaProfileId, 'Maria');
        raduId = await createChild(bogdanProfileId, 'Radu');

        // Both children have to be in a group before an invoice exists for their family: since
        // E11/S4 the amount counts active enrolments, not children on file.
        await enrolInNewGroup(app, admin, [mariaId, raduId]);

        await createInvoice(anaProfileId);
    });

    const createChild = async (parentId: number, firstName: string): Promise<number> => {
        const res = await request(app.getHttpServer())
            .post('/children')
            .set('Authorization', admin.auth)
            .send({ parentId, firstName, lastName: 'Test', birthDate: '2015-05-05' })
            .expect(201);
        return res.body.id as number;
    };

    const createInvoice = async (parentId: number): Promise<number> => {
        const res = await request(app.getHttpServer())
            .post('/invoices')
            .set('Authorization', admin.auth)
            .send({ parentIds: [parentId], monthIssued: '2026-03', dateIssued: '2026-03-01' });

        if (res.status !== 201) {
            throw new Error(`POST /invoices for parentId=${parentId} answered ${res.status}: ${JSON.stringify(res.body)}`);
        }
        return res.body[0].id as number;
    };

    describe('invoices', () => {
        it("an admin sees everyone's invoices", async () => {
            const res = await request(app.getHttpServer()).get('/invoices').set('Authorization', admin.auth).expect(200);
            expect(res.body).toHaveLength(1);
        });
    });

    describe('children', () => {
        it('an admin sees every child', async () => {
            const res = await request(app.getHttpServer()).get('/children').set('Authorization', admin.auth).expect(200);
            expect(res.body).toHaveLength(2);
        });
    });

    describe('attendance', () => {
        // The register moved onto `ClassSession`, so the fixtures did too: a group, a session of
        // that group, and marks posted against the session id.
        let classSessionId: number;

        beforeEach(async () => {
            const roomId = await createRoom(app, admin);
            const group = await request(app.getHttpServer()).post('/groups').set('Authorization', admin.auth).send(groupBody(roomId)).expect(201);
            const groupId = group.body.id as number;

            // No endpoint puts a child in a group yet, so this is the direct route. Enrolment
            // arrives with E11.
            await dataSource.query('UPDATE children SET group_id = $1 WHERE id = ANY($2)', [groupId, [mariaId, raduId]]);

            classSessionId = await createClassSession(dataSource, groupId);

            await request(app.getHttpServer())
                .post(`/attendance/session/${classSessionId}`)
                .set('Authorization', admin.auth)
                .send({
                    childrenAttendance: [
                        { childId: mariaId, present: true },
                        { childId: raduId, present: false },
                    ],
                })
                .expect(201);
        });

        it("a child's attendance comes with the class along with it", async () => {
            const res = await request(app.getHttpServer()).get(`/attendance/child/${mariaId}`).set('Authorization', admin.auth).expect(200);

            expect(res.body).toHaveLength(1);
            expect(res.body[0].present).toBe(true);
            // The date and the hours are only on the session now — a record without it would say
            // "present" with no answer to "at what?".
            expect(res.body[0].classSession.id).toBe(classSessionId);
            expect(res.body[0].classSession.date).toBe('2026-03-10');
            expect(res.body[0].classSession.room.location).toBeTruthy();
            expect(res.body[0].date).toBeUndefined();
        });

        it("an admin reads anyone's attendance", async () => {
            await request(app.getHttpServer()).get(`/attendance/child/${raduId}`).set('Authorization', admin.auth).expect(200);
        });

        it('marking the same session twice is refused', async () => {
            await request(app.getHttpServer())
                .post(`/attendance/session/${classSessionId}`)
                .set('Authorization', admin.auth)
                .send({
                    childrenAttendance: [
                        { childId: mariaId, present: true },
                        { childId: raduId, present: true },
                    ],
                })
                .expect(409);
        });

        it('a class session that does not exist is a 404, not a row written against nothing', async () => {
            await request(app.getHttpServer())
                .post('/attendance/session/999999')
                .set('Authorization', admin.auth)
                .send({ childrenAttendance: [{ childId: mariaId, present: true }] })
                .expect(404);
        });

        it('a cancelled session cannot be marked', async () => {
            const cancelled = await createClassSession(dataSource, (await groupOf(mariaId)) as number, { date: '2026-03-17', status: 'cancelled' });

            await request(app.getHttpServer())
                .post(`/attendance/session/${cancelled}`)
                .set('Authorization', admin.auth)
                .send({
                    childrenAttendance: [
                        { childId: mariaId, present: true },
                        { childId: raduId, present: true },
                    ],
                })
                .expect(400);
        });

        const groupOf = async (childId: number): Promise<number | null> => {
            const rows = await dataSource.query<{ group_id: number | null }[]>('SELECT group_id FROM children WHERE id = $1', [childId]);
            return rows[0].group_id;
        };
    });

    describe('without authentication', () => {
        it.each([['/invoices'], ['/children'], ['/profiles'], ['/locations'], ['/rooms']])('GET %s returns 401', async (path) => {
            await request(app.getHttpServer()).get(path).expect(401);
        });
    });
});
