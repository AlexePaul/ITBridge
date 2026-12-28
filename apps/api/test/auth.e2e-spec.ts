import { INestApplication } from '@nestjs/common';
import { DataSource } from 'typeorm';
import request from 'supertest';
import { App } from 'supertest/types';
import { createAdmin, createTestApp, truncateAll } from './helpers';

describe('Authentication (e2e)', () => {
    let app: INestApplication<App>;
    let dataSource: DataSource;

    beforeAll(async () => {
        ({ app, dataSource } = await createTestApp());
    });

    beforeEach(async () => {
        await truncateAll(dataSource);
    });

    afterAll(async () => {
        await app.close();
    });

    it('signs in, then calls /auth/me with the returned token', async () => {
        const user = await createAdmin(app, 'ana');

        const res = await request(app.getHttpServer()).get('/auth/me').set('Authorization', user.auth).expect(200);

        expect(res.body).toMatchObject({ username: 'ana', role: 'ADMIN' });
    });

    it('has no way to make an account from outside', async () => {
        await request(app.getHttpServer()).post('/auth/register').send({ username: 'ana', password: 'parola123' }).expect(404);
    });

    // A phone keyboard adds a space after an autocompleted word.
    it('takes the spaces off a username, and reads it whatever its capitals', async () => {
        await createAdmin(app, 'ioana.test');

        await request(app.getHttpServer()).post('/auth/login').send({ username: ' ioana.test ', password: 'parola123' }).expect(200);
        await request(app.getHttpServer()).post('/auth/login').send({ username: 'Ioana.Test', password: 'parola123' }).expect(200);
    });

    it('login with the correct password returns tokens', async () => {
        await createAdmin(app, 'ana');

        const res = await request(app.getHttpServer()).post('/auth/login').send({ username: 'ana', password: 'parola123' }).expect(200);

        expect(res.body).toMatchObject({ accessToken: expect.any(String), refreshToken: expect.any(String) });
    });

    it('login with a wrong password returns 401', async () => {
        await createAdmin(app, 'ana');

        await request(app.getHttpServer()).post('/auth/login').send({ username: 'ana', password: 'gresita' }).expect(401);
    });

    it('refresh returns a fresh access token', async () => {
        const user = await createAdmin(app, 'ana');

        const res = await request(app.getHttpServer()).post('/auth/refresh').send({ refreshToken: user.refreshToken }).expect(200);

        expect(res.body.accessToken).toEqual(expect.any(String));
    });

    it('refresh with an access token instead of a refresh token returns 401', async () => {
        const user = await createAdmin(app, 'ana');

        await request(app.getHttpServer()).post('/auth/refresh').send({ refreshToken: user.accessToken }).expect(401);
    });

    it('without an authorization header, /auth/me returns 401', async () => {
        await request(app.getHttpServer()).get('/auth/me').expect(401);
    });

    it('with a made-up token, /auth/me returns 401', async () => {
        await request(app.getHttpServer()).get('/auth/me').set('Authorization', 'Bearer nu-e-un-jwt').expect(401);
    });

    describe('POST /auth/change-password', () => {
        it('changes the password when the current one is right', async () => {
            const user = await createAdmin(app, 'ana', 'parola-veche');

            await request(app.getHttpServer())
                .post('/auth/change-password')
                .set('Authorization', user.auth)
                .send({ currentPassword: 'parola-veche', newPassword: 'parola-noua-2026' })
                .expect(200);

            await request(app.getHttpServer()).post('/auth/login').send({ username: 'ana', password: 'parola-veche' }).expect(401);
            await request(app.getHttpServer()).post('/auth/login').send({ username: 'ana', password: 'parola-noua-2026' }).expect(200);
            await request(app.getHttpServer()).post('/auth/refresh').send({ refreshToken: user.refreshToken }).expect(401);
        });

        it('refuses a wrong current password and changes nothing', async () => {
            const user = await createAdmin(app, 'ana', 'parola-veche');

            const res = await request(app.getHttpServer())
                .post('/auth/change-password')
                .set('Authorization', user.auth)
                .send({ currentPassword: 'gresita', newPassword: 'parola-noua-2026' })
                .expect(400);

            expect(res.body.code).toBe('CURRENT_PASSWORD_WRONG');
            await request(app.getHttpServer()).post('/auth/login').send({ username: 'ana', password: 'parola-veche' }).expect(200);
        });

        it('needs a token', async () => {
            await createAdmin(app, 'ana', 'parola-veche');

            await request(app.getHttpServer())
                .post('/auth/change-password')
                .send({ currentPassword: 'parola-veche', newPassword: 'parola-noua-2026' })
                .expect(401);
        });

        it('cannot be used to change anybody else', async () => {
            const ana = await createAdmin(app, 'ana', 'parola-ana');
            await createAdmin(app, 'bogdan', 'parola-bogdan');

            // There is no id to point anywhere: the account comes from the token. The closest a
            // caller can get is knowing somebody else's password, which changes their own account.
            await request(app.getHttpServer())
                .post('/auth/change-password')
                .set('Authorization', ana.auth)
                .send({ currentPassword: 'parola-bogdan', newPassword: 'parola-noua-2026' })
                .expect(400);

            await request(app.getHttpServer()).post('/auth/login').send({ username: 'bogdan', password: 'parola-bogdan' }).expect(200);
        });
    });
});
