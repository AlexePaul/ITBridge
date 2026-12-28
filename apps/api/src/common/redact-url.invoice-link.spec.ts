import { redactUrl } from './redact-url';

describe('redactUrl on an invoice link', () => {
    it.each([
        ['/public-invoices/3f2a9c1d-7b1e-4c58-9a36-0d5e8f1b2c47', '/public-invoices/3f2a9c1d[redacted]'],
        ['/public-invoices/3f2a9c1d-7b1e-4c58-9a36-0d5e8f1b2c47/pdf?x=1', '/public-invoices/3f2a9c1d[redacted]/pdf?x=1'],
        ['/invoices/12/pdf', '/invoices/12/pdf'],
    ])('logs %s as %s', (url, logged) => {
        expect(redactUrl(url)).toBe(logged);
    });
});
