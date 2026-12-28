import { INestApplication } from '@nestjs/common';
import { DataSource } from 'typeorm';
import request from 'supertest';
import { App } from 'supertest/types';
import type { ClassAnnouncement } from 'src/modules/class-session/class-announcement.service';
import { createClassSession, createRoom, createTestApp, groupBody, promoteToAdmin, registerUser, TestUser, truncateAll } from './helpers';

/** Who to write to on WhatsApp after a class changed, on real rows: the outbox's keys are the query. */
describe('The families told about a class (e2e)', () => {
    let app: INestApplication<App>;
    let dataSource: DataSource;
    let admin: TestUser;
    let groupId: number;
    let sessionId: number;

    beforeAll(async () => {
        ({ app, dataSource } = await createTestApp());
    });

    afterAll(async () => {
        await app.close();
    });

    const family = async (body: Record<string, unknown>) => {
        const profile = await request(app.getHttpServer()).post('/profiles').set('Authorization', admin.auth).send(body).expect(201);
        const child = await request(app.getHttpServer())
            .post('/children')
            .set('Authorization', admin.auth)
            .send({ firstName: 'Copil', lastName: String(body.lastName), birthDate: '2016-01-01', parentId: profile.body.id })
            .expect(201);
        await request(app.getHttpServer()).post(`/children/${child.body.id}/groups/${groupId}`).set('Authorization', admin.auth).expect(201);
        return profile.body.id as number;
    };

    beforeEach(async () => {
        await truncateAll(dataSource);
        admin = await promoteToAdmin(app, dataSource, await registerUser(app, 'admin'));
        const roomId = await createRoom(app, admin, { slug: 'anunt', name: 'Anunțuri' });
        const group = await request(app.getHttpServer()).post('/groups').set('Authorization', admin.auth).send(groupBody(roomId)).expect(201);
        groupId = group.body.id as number;
        await family({ firstName: 'Ana', lastName: 'Pop', email: 'ana@example.com', phone: '+40700000001' });
        await family({ firstName: 'Zoe', lastName: 'Radu', phone: '+40700000002' });
        sessionId = await createClassSession(dataSource, groupId, { date: '2027-04-05' });
    });

    const announcement = async (id = sessionId): Promise<ClassAnnouncement> =>
        (await request(app.getHttpServer()).get(`/class-sessions/${id}/announcement`).set('Authorization', admin.auth).expect(200)).body as ClassAnnouncement;
    const put = (action: string, body: Record<string, unknown> = {}) =>
        request(app.getHttpServer()).put(`/class-sessions/${sessionId}/${action}`).set('Authorization', admin.auth).send(body).expect(200);

    it('is empty before anything was announced', async () => {
        expect(await announcement()).toEqual({ key: null, families: [] });
    });

    it('puts the family without an email first, each with its number and the message written', async () => {
        await put('cancel', { reason: 'Profesorul este bolnav' });
        await dataSource.query(`UPDATE outbox SET status = 'sent' WHERE "to" = 'ana@example.com'`);

        const { families } = await announcement();

        expect(families.map(({ name, phone, emailed }) => ({ name, phone, emailed }))).toEqual([
            { name: 'Zoe Radu', phone: '+40700000002', emailed: false },
            { name: 'Ana Pop', phone: '+40700000001', emailed: true },
        ]);
        expect(families[0].text).toContain('Profesorul este bolnav');
    });

    it('speaks of the last change only', async () => {
        await put('cancel', { reason: 'Profesorul este bolnav' });
        const first = await announcement();
        await put('reinstate');

        const second = await announcement();

        expect(second.key).not.toBe(first.key);
        expect(second.families).toHaveLength(2);
        expect(second.families[0].text).toContain('se ține');
    });

    // Email is off here, as it can be in production: a queued message has reached nobody.
    it('counts nobody as emailed while no email leaves', async () => {
        await put('cancel', { reason: 'Profesorul este bolnav' });
        expect((await announcement()).families.map(({ emailed }) => emailed)).toEqual([false, false]);
    });

    it('greets the parent whose phone it opens', async () => {
        await dataSource.query(
            `UPDATE profiles SET "messagesToSecond" = true, "secondFirstName" = 'Mihai', "secondLastName" = 'Pop', "secondPhone" = '+40700000009' WHERE "firstName" = 'Ana'`,
        );
        await put('cancel', { reason: 'Profesorul este bolnav' });

        const mihai = (await announcement()).families.find(({ name }) => name === 'Mihai Pop');
        expect(mihai).toMatchObject({ phone: '+40700000009', text: expect.stringContaining('Bună, Mihai!') as string });
    });

    it('does not offer the note about a move once the class is off without a word', async () => {
        await put('cancel', { reason: 'Profesorul este bolnav' });
        await put('reinstate');
        await dataSource.query(`DELETE FROM outbox WHERE "dedupeKey" LIKE 'class-cancelled:%'`);
        await dataSource.query(`UPDATE class_sessions SET status = 'cancelled' WHERE id = $1`, [sessionId]);
        expect(await announcement()).toEqual({ key: null, families: [] });
    });

    it('does not take another class for this one because its number starts the same', async () => {
        await put('cancel', { reason: 'Profesorul este bolnav' });
        const longer = await createClassSession(dataSource, groupId, { date: '2027-04-12' });
        await dataSource.query('UPDATE class_sessions SET id = $1, status = $2 WHERE id = $3', [Number(`${sessionId}0`), 'cancelled', longer]);
        expect(await announcement(Number(`${sessionId}0`))).toEqual({ key: null, families: [] });
    });

    it('is the office’s alone', async () => {
        const other = await registerUser(app, 'parinte');
        await request(app.getHttpServer()).get(`/class-sessions/${sessionId}/announcement`).set('Authorization', other.auth).expect(403);
    });
});
