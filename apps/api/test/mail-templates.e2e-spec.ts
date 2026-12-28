import { INestApplication } from '@nestjs/common';
import { DataSource } from 'typeorm';
import request from 'supertest';
import { App } from 'supertest/types';
import { createAdmin, createFamily, createTestApp, TestUser, truncateAll } from './helpers';

/**
 * The acceptance of E17/S2, end to end: a template edited through the API changes the next message
 * that goes out, with no deploy in between. The registration flow is the sender under test because
 * it queues two messages in the same transaction as the account it creates.
 */
describe('Mail templates (e2e)', () => {
    let app: INestApplication<App>;
    let dataSource: DataSource;
    let admin: TestUser;

    beforeAll(async () => {
        ({ app, dataSource } = await createTestApp());
    });

    afterAll(async () => {
        await app.close();
    });

    beforeEach(async () => {
        await truncateAll(dataSource);
        admin = await createAdmin(app, 'admin.templates');
    });

    /** A consent recorded by the office tells the family at once, so it is the shortest way to one queued message. */
    const consentGiven = async (name: string) => {
        const family = await createFamily(app, name);
        const child = await request(app.getHttpServer())
            .post('/children')
            .set('Authorization', admin.auth)
            .send({ firstName: 'Matei', lastName: 'Pop', birthDate: '2016-05-01', parentId: family.profileId })
            .expect(201);
        await request(app.getHttpServer())
            .put(`/privacy/consents/${child.body.id as number}/promotion`)
            .set('Authorization', admin.auth)
            .expect(200);
    };

    const outboxRow = async (subjectLike: string, to: string) =>
        dataSource.query<{ subject: string; bodyText: string; bodyHtml: string | null }[]>(
            `SELECT "subject", "bodyText", "bodyHtml" FROM "outbox" WHERE "subject" LIKE $1 AND "to" = $2`,
            [subjectLike, to],
        );

    it('a consent queues the default wording, HTML variant included', async () => {
        await consentGiven('parinte.unu');

        const rows = await outboxRow('Acordul pentru lucrările%', 'parinte.unu@example.com');
        expect(rows).toHaveLength(1);
        expect(rows[0].bodyText).toContain('Matei');
        // S2 promises both variants; the parent-facing mails carry HTML now.
        expect(rows[0].bodyHtml).toContain('IT Bridge School');
    });

    it('an edited template changes the next message — no deploy in between', async () => {
        await request(app.getHttpServer())
            .put('/mail-templates/publication-consent-granted')
            .set('Authorization', admin.auth)
            .send({ subject: 'Bine ai venit, {{firstName}}!', bodyText: 'Scrie-ne: {{contactUrl}}', bodyHtml: null })
            .expect(200);

        await consentGiven('parinte.doi');

        const rows = await outboxRow('Bine ai venit%', 'parinte.doi@example.com');
        expect(rows).toHaveLength(1);
        expect(rows[0].bodyText).toContain('Scrie-ne: http');
        expect(rows[0].bodyHtml).toBeNull();
    });

    it('revert goes back to the code, and the next message proves it', async () => {
        await request(app.getHttpServer())
            .put('/mail-templates/publication-consent-granted')
            .set('Authorization', admin.auth)
            .send({ subject: 'Altceva', bodyText: 'X {{contactUrl}}' })
            .expect(200);
        await request(app.getHttpServer()).delete('/mail-templates/publication-consent-granted').set('Authorization', admin.auth).expect(200);

        await consentGiven('parinte.trei');

        expect(await outboxRow('Acordul pentru lucrările%', 'parinte.trei@example.com')).toHaveLength(1);
    });

    it('the preview renders the draft with sample data, without saving anything', async () => {
        const res = await request(app.getHttpServer())
            .post('/mail-templates/publication-consent-granted/preview')
            .set('Authorization', admin.auth)
            .send({ subject: 'Salut, {{firstName}} / {{typo}}' })
            .expect(201);

        expect(res.body.subject).toBe('Salut, Ana / {{typo}}');

        const list = await request(app.getHttpServer()).get('/mail-templates').set('Authorization', admin.auth).expect(200);
        expect(list.body.find((row: { key: string }) => row.key === 'publication-consent-granted').customized).toBe(false);
    });

    it('refuses a key the code never sends', async () => {
        await request(app.getHttpServer()).put('/mail-templates/newsletter').set('Authorization', admin.auth).send({ subject: 'S', bodyText: 'B' }).expect(404);
    });
});
