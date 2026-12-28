import { INestApplication } from '@nestjs/common';
import request from 'supertest';
import { App } from 'supertest/types';
import { DataSource } from 'typeorm';
import { createTestApp, linkSmartBillClient, promoteToAdmin, registerUser, SMARTBILL_CLIENT, TestUser, truncateAll } from './helpers';

/** The link between a family and the client the school keeps in SmartBill. */
describe('SmartBill clients (e2e)', () => {
    let app: INestApplication<App>;
    let dataSource: DataSource;
    let admin: TestUser;

    const server = () => app.getHttpServer();
    const family = async (body: Record<string, unknown>): Promise<number> => {
        const res = await request(server()).post('/profiles').set('Authorization', admin.auth).send(body).expect(201);
        return res.body.id as number;
    };
    const clientOf = async (id: number): Promise<unknown> => {
        const [row] = await dataSource.query(`SELECT "smartBillClient" AS client FROM profiles WHERE id = $1`, [id]);
        return row.client;
    };

    beforeAll(async () => {
        ({ app, dataSource } = await createTestApp());
    });
    beforeEach(async () => {
        await truncateAll(dataSource);
        admin = await promoteToAdmin(app, dataSource, await registerUser(app, 'admin'));
    });
    afterAll(async () => {
        await app.close();
    });

    it('links by hand, with Bucharest written as e-Factura wants it, and refuses it without a sector', async () => {
        const id = await family({ firstName: 'Ana', lastName: 'Pop' });
        await request(server())
            .put(`/smartbill-clients/${id}`)
            .set('Authorization', admin.auth)
            .send({ name: 'POP ANA', address: 'Str. X 1', city: 'București', county: 'sector 3' })
            .expect(200);
        expect(await clientOf(id)).toEqual({ name: 'POP ANA', address: 'Str. X 1', city: 'Sector 3', county: 'Bucuresti' });

        const refused = await request(server())
            .put(`/smartbill-clients/${id}`)
            .set('Authorization', admin.auth)
            .send({ name: 'POP ANA', address: 'Str. X 1', city: 'București', county: 'București' })
            .expect(400);
        expect(refused.body.code).toBe('SMARTBILL_CLIENT_NEEDS_SECTOR');
    });

    it('links a pasted list by name and gives back the client nobody took', async () => {
        const ana = await family({ firstName: 'Ana', lastName: 'Pop' });
        const maria = await family({ firstName: 'Maria', lastName: 'Ionescu', secondFirstName: 'Dan', secondLastName: 'Ionescu' });
        const text = [
            'Client\tAdresa',
            'Pop Ana-Maria\tStr. X 1, Loc.Sector 6, Jud. Bucuresti, Tara Romania',
            'Ionescu Dan\tStr. Y 2, Loc.Chitila, Jud. Ilfov, Tara Romania',
            'Altcineva Ion\tStr. Z 3, Loc.Sector 1, Jud. Bucuresti, Tara Romania',
        ].join('\n');

        const res = await request(server()).post('/smartbill-clients/paste').set('Authorization', admin.auth).send({ text }).expect(200);

        expect(res.body).toMatchObject({ read: 3, linked: 2, left: [{ name: 'Altcineva Ion' }] });
        expect(await clientOf(ana)).toMatchObject({ name: 'Pop Ana-Maria', city: 'Sector 6' });
        expect(await clientOf(maria)).toMatchObject({ name: 'Ionescu Dan', county: 'Ilfov' });
        await request(server()).post('/smartbill-clients/paste').set('Authorization', admin.auth).send({ text: 'nimic' }).expect(400);
    });

    it('asks again when the invoice moves to another person, not when a phone changes', async () => {
        const id = await family({ firstName: 'Familia', lastName: 'Test' });
        await linkSmartBillClient(app, admin, id);

        await request(server()).put(`/profiles/${id}`).set('Authorization', admin.auth).send({ address: 'Str. Alta 2' }).expect(200);
        expect(await clientOf(id)).toEqual(SMARTBILL_CLIENT);

        await request(server()).put(`/profiles/${id}`).set('Authorization', admin.auth).send({ firstName: 'Mihai' }).expect(200);
        expect(await clientOf(id)).toBeNull();
    });

    it('is the office’s alone', async () => {
        const parent = await registerUser(app, 'parinte');
        await request(server()).get('/smartbill-clients/missing').set('Authorization', parent.auth).expect(403);
        await request(server()).post('/smartbill-clients/paste').set('Authorization', parent.auth).send({ text: 'x' }).expect(403);
        await request(server()).put('/smartbill-clients/1').set('Authorization', parent.auth).send(SMARTBILL_CLIENT).expect(403);
    });
});
