import { INestApplication } from '@nestjs/common';
import { DataSource } from 'typeorm';
import request from 'supertest';
import { App } from 'supertest/types';
import { createTestApp, truncateAll } from './helpers';

/** Cover for E05/S5 and S6. */
describe('Health and rate limiting (e2e)', () => {
    let app: INestApplication<App>;
    let dataSource: DataSource;

    beforeAll(async () => {
        ({ app, dataSource } = await createTestApp({ throttling: true }));
    });

    afterAll(async () => {
        await app.close();
    });

    beforeEach(async () => {
        await truncateAll(dataSource);
    });

    describe('/health', () => {
        it('answers without a token', async () => {
            const res = await request(app.getHttpServer()).get('/health').expect(200);
            // The site's production build waits for this value (`apps/web/scripts/wait-for-api.mjs`).
            expect(res.body).toHaveProperty('commit');

            expect(res.body.status).toBe('ok');
        });

        it('answers quickly, because it touches nothing', async () => {
            // A liveness probe that queried the database would turn a slow database into a restart
            // loop. The budget is generous; the point is that it does no I/O.
            const started = Date.now();
            await request(app.getHttpServer()).get('/health').expect(200);

            expect(Date.now() - started).toBeLessThan(200);
        });
    });

    describe('/ready', () => {
        it('reports the database as reachable', async () => {
            const res = await request(app.getHttpServer()).get('/ready').expect(200);

            expect(res.body.checks.database).toBe('ok');
        });

        it('answers 503 when the database is gone, and says nothing else', async () => {
            // Destroying the pool is the closest we get to pulling the plug without stopping the
            // container underneath the whole suite.
            await dataSource.destroy();
            try {
                const res = await request(app.getHttpServer()).get('/ready').expect(503);
                expect(JSON.stringify(res.body)).not.toContain('password');
            } finally {
                await dataSource.initialize();
            }
        });
    });

    describe('rate limiting on credential routes', () => {
        it('blocks the address after five wrong passwords, and throttles the route after ten requests', async () => {
            const attempt = () => request(app.getHttpServer()).post('/auth/login').send({ username: 'nimeni', password: 'gresita' });

            // Two limits meet on this route. Five wrong passwords block the address, so the sixth
            // is refused before the password is read; the throttler counts every request, refused
            // or not, and takes over at the eleventh.
            const answers: { status: number; code: unknown }[] = [];
            for (let i = 0; i < 12; i++) {
                const res = await attempt();
                answers.push({ status: res.status, code: (res.body as { code?: unknown }).code });
            }

            expect(answers.slice(0, 5).every((a) => a.status === 401)).toBe(true);
            expect(answers.slice(5, 10).every((a) => a.status === 429 && a.code === 'LOGIN_BLOCKED')).toBe(true);
            expect(answers[10].status).toBe(429);
            expect(answers[10].code).not.toBe('LOGIN_BLOCKED');
        });

        it('does not throttle ordinary reads at the same rate', async () => {
            // The global ceiling is far higher, so normal browsing is unaffected.
            for (let i = 0; i < 15; i++) {
                await request(app.getHttpServer()).get('/health').expect(200);
            }
        });
    });
});
