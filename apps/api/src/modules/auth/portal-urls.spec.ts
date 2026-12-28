import { appBase } from './portal-urls';

describe('where a link to an office screen goes', () => {
    const before = process.env.SITE_URL;
    afterEach(() => {
        if (before === undefined) delete process.env.SITE_URL;
        else process.env.SITE_URL = before;
    });

    it('is the app’s own host in production: the public one answers 404 on the admin area', () => {
        delete process.env.SITE_URL;
        expect(appBase()).toBe('https://app.itbridgeschool.com');
        process.env.SITE_URL = 'https://itbridgeschool.com';
        expect(appBase()).toBe('https://app.itbridgeschool.com');
    });

    it('is the one host there is anywhere else', () => {
        process.env.SITE_URL = 'http://localhost:3001';
        expect(appBase()).toBe('http://localhost:3001');
    });
});
