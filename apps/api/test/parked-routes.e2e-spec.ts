import { INestApplication } from '@nestjs/common';
import { DataSource } from 'typeorm';
import request from 'supertest';
import { App } from 'supertest/types';
import { Lead } from 'src/entities/lead.entity';
import { Profile } from 'src/entities/profile.entity';
import { User } from 'src/entities/user.entity';
import { createOrResetAdmin } from 'src/modules/user/admin-account';
import { createTestApp, registrationBody, truncateAll } from './helpers';

/** The API as it is deployed: every other suite opens the parked routes to test what is behind them. */
describe('Parked public routes (e2e)', () => {
    let app: INestApplication<App>;
    let dataSource: DataSource;

    beforeAll(async () => {
        ({ app, dataSource } = await createTestApp({ parked: true }));
    });

    beforeEach(async () => {
        await truncateAll(dataSource);
    });

    afterAll(async () => {
        await app.close();
    });

    it('refuses a registration and writes no account', async () => {
        await request(app.getHttpServer()).post('/auth/register').send(registrationBody('strain')).expect(404);

        expect(await dataSource.getRepository(User).count()).toBe(0);
        expect(await dataSource.getRepository(Profile).count()).toBe(0);
    });

    it('refuses a trial booking and keeps no lead', async () => {
        await request(app.getHttpServer())
            .post('/trial/bookings')
            .send({
                parentName: 'Ioana Popescu',
                parentEmail: 'ioana.popescu@example.com',
                childFirstName: 'Matei',
                childLastName: 'Popescu',
                childBirthDate: '2016-04-04',
            })
            .expect(404);

        expect(await dataSource.getRepository(Lead).count()).toBe(0);
        expect(await dataSource.getRepository(Profile).count()).toBe(0);
    });

    it('answers as a route that does not exist, before reading the body or the query', async () => {
        const parked = await request(app.getHttpServer()).post('/auth/register').send({ nonsense: true }).expect(404);
        const missing = await request(app.getHttpServer()).post('/auth/nothing-here').send({ nonsense: true }).expect(404);
        await request(app.getHttpServer()).get('/trial/slots').expect(404);

        const shape = (body: { code: string; message: string }) => ({ keys: Object.keys(body).sort(), code: body.code, message: body.message });
        expect(shape(missing.body as { code: string; message: string }).code).toBeDefined();
        expect(shape(parked.body as { code: string; message: string })).toEqual({
            ...shape(missing.body as { code: string; message: string }),
            message: 'Cannot POST /auth/register',
        });
    });

    it('leaves the office working: an account from the command line, signing in, adding a family, writing down a request', async () => {
        // The one way an account is made while registration is parked: `pnpm admin:create`.
        await createOrResetAdmin(dataSource, { username: 'birou', password: 'o-parola-de-birou', reset: false });
        const login = await request(app.getHttpServer()).post('/auth/login').send({ username: 'birou', password: 'o-parola-de-birou' }).expect(200);
        const auth = `Bearer ${(login.body as { accessToken: string }).accessToken}`;

        await request(app.getHttpServer()).get('/users/pending').set('Authorization', auth).expect(200);
        await request(app.getHttpServer()).post('/profiles').set('Authorization', auth).send({ firstName: 'Ana', lastName: 'Pop' }).expect(201);
        await request(app.getHttpServer())
            .post('/leads')
            .set('Authorization', auth)
            .send({
                parentName: 'Dan Ionescu',
                parentPhone: '0712345678',
                childFirstName: 'Mara',
                childLastName: 'Ionescu',
                childBirthDate: '2016-04-04',
                source: 'phone',
            })
            .expect(201);
    });
});
