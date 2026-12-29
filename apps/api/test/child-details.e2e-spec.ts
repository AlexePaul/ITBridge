import { INestApplication } from '@nestjs/common';
import { DataSource } from 'typeorm';
import request from 'supertest';
import { App } from 'supertest/types';
import { createAdmin, createFamily, createTestApp, enrolInNewGroup, TestUser, truncateAll } from './helpers';
import { schoolDay } from 'src/common/school-clock';
import { addDays, parseIsoDate, toIsoDate } from 'src/modules/class-session/class-session.dates';

/**
 * What a child's details may be: a name is a name (trimmed, not empty, not longer than its column), and
 * a birth date is a day that has already happened on the school's clock. Every refusal is in Romanian,
 * because the form shows the server's sentence.
 */
describe("A child's details (e2e)", () => {
    let app: INestApplication<App>;
    let dataSource: DataSource;

    let admin: TestUser;
    let anaProfileId: number;

    beforeAll(async () => {
        ({ app, dataSource } = await createTestApp());
    });

    afterAll(async () => {
        await app.close();
    });

    beforeEach(async () => {
        await truncateAll(dataSource);
        admin = await createAdmin(app, 'admin.copii');
        anaProfileId = (await createFamily(app, 'ana.copii')).profileId;
    });

    const add = (body: Record<string, unknown>) =>
        request(app.getHttpServer())
            .post('/children')
            .set('Authorization', admin.auth)
            .send({ firstName: 'Maria', lastName: 'Pop', birthDate: '2016-04-02', parentId: anaProfileId, ...body });

    const correct = (childId: number, body: Record<string, unknown>) =>
        request(app.getHttpServer()).put(`/children/${childId}`).set('Authorization', admin.auth).send(body);

    const childRow = async (childId: number) => {
        const rows = await dataSource.query<{ firstName: string; lastName: string; birthDate: string }[]>(
            `SELECT "firstName", "lastName", to_char("birthDate", 'YYYY-MM-DD') AS "birthDate" FROM children WHERE id = $1`,
            [childId],
        );
        return rows[0];
    };

    const tomorrow = () => toIsoDate(addDays(parseIsoDate(schoolDay(new Date())), 1));

    describe('adding a child', () => {
        it('writes the child on the family, with the names trimmed', async () => {
            const created = await add({ firstName: '  Maria ', lastName: 'Pop  ' }).expect(201);

            expect(await childRow(created.body.id as number)).toEqual({ firstName: 'Maria', lastName: 'Pop', birthDate: '2016-04-02' });
        });

        /** `@IsNotEmpty()` passed "   ", so a name of spaces was stored as the child's name. */
        it('refuses a name of spaces, in Romanian, and writes nothing', async () => {
            const refused = await add({ firstName: '   ' }).expect(400);

            expect((refused.body.details as string[]).join(' ')).toContain('Prenumele copilului trebuie să aibă între 1 și 100 de caractere');
            expect(await dataSource.query('SELECT id FROM children')).toHaveLength(0);
        });

        /** The column is `varchar(100)`: a longer name was the driver's error, not a sentence. */
        it('refuses a name longer than its column, in Romanian', async () => {
            const refused = await add({ lastName: 'P'.repeat(101) }).expect(400);

            expect((refused.body.details as string[]).join(' ')).toContain('Numele de familie al copilului');
        });

        /** A timestamp is not a day; Postgres would have turned it into one on its own clock. */
        it('takes a birth date as a day and nothing else', async () => {
            const refused = await add({ birthDate: '2016-04-02T23:30:00.000Z' }).expect(400);

            expect((refused.body.details as string[]).join(' ')).toContain('Data nașterii nu pare validă');
        });

        it('refuses a birth date after today on the school clock', async () => {
            const refused = await add({ birthDate: tomorrow() }).expect(400);

            expect(refused.body.code).toBe('BIRTH_DATE_IN_FUTURE');
            expect(await dataSource.query('SELECT id FROM children')).toHaveLength(0);
        });
    });

    describe('correcting a child', () => {
        /** The trail keeps the field names, never the values. */
        it('corrects the name and birth date of a child the school has enrolled', async () => {
            const childId = (await add({}).expect(201)).body.id as number;
            await enrolInNewGroup(app, admin, [childId]);

            await correct(childId, { firstName: 'Mara', birthDate: '2016-05-02' }).expect(200);

            expect(await childRow(childId)).toEqual({ firstName: 'Mara', lastName: 'Pop', birthDate: '2016-05-02' });
            const trail = await dataSource.query<{ changes: Record<string, unknown> }[]>(
                `SELECT changes FROM audit_log WHERE entity_type = 'Child' AND entity_id = $1 AND action = 'UPDATED'`,
                [childId],
            );
            expect(trail).toHaveLength(1);
            expect(Object.keys(trail[0].changes).sort()).toEqual(['birthDate', 'firstName']);
            expect(JSON.stringify(trail[0].changes)).not.toContain('Mara');
        });

        it('refuses a birth date corrected to a day after today', async () => {
            const childId = (await add({}).expect(201)).body.id as number;

            const refused = await correct(childId, { birthDate: tomorrow() }).expect(400);

            expect(refused.body.code).toBe('BIRTH_DATE_IN_FUTURE');
            expect((await childRow(childId)).birthDate).toBe('2016-04-02');
        });

        it('leaves a field sent empty as it was', async () => {
            const childId = (await add({}).expect(201)).body.id as number;

            await correct(childId, { firstName: '', lastName: 'Popa' }).expect(200);

            expect(await childRow(childId)).toMatchObject({ firstName: 'Maria', lastName: 'Popa' });
        });
    });
});
