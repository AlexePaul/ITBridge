import { INestApplication } from '@nestjs/common';
import request from 'supertest';
import { App } from 'supertest/types';
import { DataSource } from 'typeorm';
import { FAKE_CREDENTIALS, FakeSmartBill, type FakeClient } from './fake-smartbill';
import { createAdmin, createTestApp, linkSmartBillClient, SMARTBILL_CLIENT, TestUser, truncateAll } from './helpers';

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
        admin = await createAdmin(app);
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

    describe('read from SmartBill', () => {
        const fake = new FakeSmartBill();
        const settings = { SMARTBILL_MODE: 'draft', SMARTBILL_CIF: FAKE_CREDENTIALS.cif, SMARTBILL_V3_TOKEN: FAKE_CREDENTIALS.v3Token };
        const listed = (id: string, name: string, over: Partial<FakeClient> = {}): FakeClient => ({
            id: `cus_${id}`,
            name,
            address: 'Str. X 1',
            city: 'Sector 6',
            county: 'Bucuresti',
            ...over,
        });
        const refresh = async () => (await request(server()).post('/smartbill-clients/refresh').set('Authorization', admin.auth).expect(200)).body;
        let baseUrl: string;

        beforeAll(async () => {
            baseUrl = await fake.start();
        });
        beforeEach(() => {
            fake.reset();
            Object.assign(process.env, settings, { SMARTBILL_BASE_URL: baseUrl });
        });
        afterEach(() => {
            for (const key of [...Object.keys(settings), 'SMARTBILL_BASE_URL']) delete process.env[key];
        });
        afterAll(async () => {
            await fake.stop();
        });

        it('links from any page of the list, says who has no address, and only reads', async () => {
            const ana = await family({ firstName: 'Ana', lastName: 'Pop' });
            const ion = await family({ firstName: 'Ion', lastName: 'Radu' });
            for (let n = 0; n < 100; n++) fake.clients.push(listed(`f${n}`, `Firma Numarul${n}`));
            fake.clients.push(listed('ana', 'POP ANA'), listed('ion', 'Radu Ion', { address: '' }));

            expect(await refresh()).toMatchObject({ automatic: true, problem: null, linked: 1, updated: 0, incomplete: [ion] });

            expect(await clientOf(ana)).toEqual({ name: 'POP ANA', address: 'Str. X 1', city: 'Sector 6', county: 'Bucuresti' });
            expect(await clientOf(ion)).toBeNull();
            expect(fake.requests).toHaveLength(2);
            expect(fake.requests.every((asked) => asked.method === 'GET')).toBe(true);
        });

        it('follows an address corrected in SmartBill, and keeps a choice made by hand', async () => {
            const ana = await family({ firstName: 'Ana', lastName: 'Pop' });
            const other = await family({ firstName: 'Familia', lastName: 'Test' });
            await linkSmartBillClient(app, admin, other);
            fake.clients.push(listed('ana', 'Pop Ana'));
            await refresh();
            fake.clients[0].address = 'Str. Noua 9';

            expect(await refresh()).toMatchObject({ linked: 0, updated: 1 });

            expect(await clientOf(ana)).toMatchObject({ address: 'Str. Noua 9' });
            expect(await clientOf(other)).toEqual(SMARTBILL_CLIENT);
        });

        it('changes nothing with a wrong token, and asks nothing without one', async () => {
            const ana = await family({ firstName: 'Ana', lastName: 'Pop' });
            fake.clients.push(listed('ana', 'Pop Ana'));
            process.env.SMARTBILL_V3_TOKEN = 'wrong';
            expect(await refresh()).toMatchObject({ automatic: true, problem: 'access', linked: 0 });

            delete process.env.SMARTBILL_V3_TOKEN;
            fake.requests.length = 0;
            expect(await refresh()).toMatchObject({ automatic: false, problem: null });
            expect(fake.requests).toHaveLength(0);
            expect(await clientOf(ana)).toBeNull();
        });
    });

    it('asks again when the invoice moves to another person, not when a phone changes', async () => {
        const id = await family({ firstName: 'Familia', lastName: 'Test' });
        await linkSmartBillClient(app, admin, id);

        await request(server()).put(`/profiles/${id}`).set('Authorization', admin.auth).send({ address: 'Str. Alta 2' }).expect(200);
        expect(await clientOf(id)).toEqual(SMARTBILL_CLIENT);

        await request(server()).put(`/profiles/${id}`).set('Authorization', admin.auth).send({ firstName: 'Mihai' }).expect(200);
        expect(await clientOf(id)).toBeNull();
    });

    it('answers nobody without a session', async () => {
        await request(server()).get('/smartbill-clients/missing').expect(401);
        await request(server()).post('/smartbill-clients/paste').send({ text: 'x' }).expect(401);
        await request(server()).post('/smartbill-clients/refresh').expect(401);
        await request(server()).put('/smartbill-clients/1').send(SMARTBILL_CLIENT).expect(401);
    });
});
