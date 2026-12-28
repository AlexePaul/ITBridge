import { INestApplication } from '@nestjs/common';
import { DataSource } from 'typeorm';
import request from 'supertest';
import { App } from 'supertest/types';
import { WebPushError } from 'web-push';
import { createTestApp, promoteToAdmin, registerUser, TestUser, truncateAll } from './helpers';
import { PushService } from 'src/modules/push/push.service';

/** The office's phones: who is remembered, who is told, and who is forgotten. Nothing leaves the machine. */
describe('Phone notifications (e2e)', () => {
    let app: INestApplication<App>;
    let dataSource: DataSource;
    let admin: TestUser;
    let push: PushService;
    let deliver: jest.SpyInstance;

    const phone = (name: string) => ({ endpoint: `https://fcm.googleapis.com/fcm/send/${name}`, keys: { p256dh: 'p256dh', auth: 'auth' } });
    const subscribe = (body: object, user = admin) => request(app.getHttpServer()).post('/push/subscribe').set('Authorization', user.auth).send(body);
    const remembered = async () => (await dataSource.query<unknown[]>('SELECT id FROM push_subscriptions')).length;
    const MESSAGE = { title: 'Scratch nu are prezența făcută', body: '16:00', url: '/admin/attendance/azi?ora=7', tag: 'register:7' };

    beforeAll(async () => {
        ({ app, dataSource } = await createTestApp());
        push = app.get(PushService);
        deliver = jest.spyOn(push, 'deliver');
    });

    beforeEach(async () => {
        await truncateAll(dataSource);
        deliver.mockReset().mockResolvedValue(undefined);
        admin = await promoteToAdmin(app, dataSource, await registerUser(app, 'admin'));
    });

    afterAll(async () => {
        await app.close();
    });

    it('says hello once, not at every opening of the app', async () => {
        await subscribe(phone('a')).expect(204);
        await subscribe(phone('a')).expect(204);

        expect(await remembered()).toBe(1);
        expect(deliver).toHaveBeenCalledTimes(1);
    });

    it('sends the screen a tap opens, to every phone of the office', async () => {
        await subscribe(phone('a')).expect(204);
        await subscribe(phone('b')).expect(204);
        deliver.mockClear();

        expect(await push.notifyOffice(MESSAGE)).toBe(2);
        expect(JSON.parse(deliver.mock.calls[0][1] as string)).toMatchObject({ url: MESSAGE.url });
    });

    it('forgets a phone the push service says is gone, and keeps one that only failed', async () => {
        await subscribe(phone('gone')).expect(204);
        await subscribe(phone('busy')).expect(204);
        deliver.mockImplementation((row: { endpoint: string }) =>
            Promise.reject(new WebPushError('refused', row.endpoint.endsWith('gone') ? 410 : 503, {}, '', row.endpoint)),
        );

        expect(await push.notifyOffice(MESSAGE)).toBe(0);
        expect(await dataSource.query('SELECT endpoint FROM push_subscriptions')).toEqual([{ endpoint: phone('busy').endpoint }]);
    });

    it('turns off on request', async () => {
        await subscribe(phone('a')).expect(204);
        await request(app.getHttpServer())
            .post('/push/unsubscribe')
            .set('Authorization', admin.auth)
            .send({ endpoint: phone('a').endpoint })
            .expect(204);
        expect(await remembered()).toBe(0);
    });

    it('takes only the browsers’ own push services, and only from the office', async () => {
        await subscribe({ ...phone('a'), endpoint: 'https://example.com/anything' }).expect(400);
        await subscribe({ ...phone('a'), endpoint: 'https://169.254.169.254/latest' }).expect(400);
        const parent = await registerUser(app, 'ana');
        await subscribe(phone('a'), parent).expect(403);
        expect(await remembered()).toBe(0);
    });
});
