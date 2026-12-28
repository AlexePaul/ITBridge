import { INestApplication } from '@nestjs/common';
import { DataSource } from 'typeorm';
import request from 'supertest';
import { App } from 'supertest/types';
import { createTestApp, enrolInNewGroup, promoteToAdmin, registerUser, truncateAll, TestUser } from './helpers';

/**
 * The invoice behind the link the office sends on WhatsApp. The one read of a family's data with no
 * account in front of it, so what it leaves out is tested as closely as what it says.
 */
describe('Public invoice link (e2e)', () => {
    let app: INestApplication<App>;
    let dataSource: DataSource;
    let admin: TestUser;
    let parentId: number;
    let invoice: { id: number; publicId: string };

    // The account is the machine's setting, so the suite brings its own.
    const account = { SCHOOL_LEGAL_NAME: 'IT Bridge School SRL', SCHOOL_IBAN: 'RO49AAAA1B31007593840000', SCHOOL_BANK: 'BCR' };
    const machine = { ...process.env };

    beforeAll(async () => {
        Object.assign(process.env, account);
        ({ app, dataSource } = await createTestApp({ realStorage: true }));
    });

    afterAll(async () => {
        await app.close();
        process.env = machine;
    });

    beforeEach(async () => {
        await truncateAll(dataSource);
        admin = await promoteToAdmin(app, dataSource, await registerUser(app, 'admin'));
        const profile = await request(app.getHttpServer())
            .post('/profiles')
            .set('Authorization', admin.auth)
            .send({ firstName: 'Ana', lastName: 'Pop', email: 'ana@example.com', phone: '+40700000001' })
            .expect(201);
        parentId = profile.body.id as number;
        const child = await request(app.getHttpServer())
            .post('/children')
            .set('Authorization', admin.auth)
            .send({ parentId, firstName: 'Maria', lastName: 'Pop', birthDate: '2016-04-04' })
            .expect(201);
        await enrolInNewGroup(app, admin, [child.body.id as number]);
        const issued = await request(app.getHttpServer())
            .post('/invoices')
            .set('Authorization', admin.auth)
            .send({ parentIds: [parentId], monthIssued: '2026-03', dateIssued: '2026-04-01' })
            .expect(201);
        invoice = issued.body[0] as typeof invoice;
    });

    const open = (publicId: string) => request(app.getHttpServer()).get(`/public-invoices/${publicId}`);

    it('shows the invoice, and nothing else about the family', async () => {
        const res = await open(invoice.publicId).expect(200);

        expect(res.body).toEqual({
            billedTo: 'Ana Pop',
            monthIssued: '2026-03',
            dateIssued: '2026-04-01',
            dueOn: '2026-04-08',
            amount: 350,
            paid: 0,
            outstanding: 350,
            paymentReference: `factura nr. ${invoice.id}`,
            transfer: { beneficiary: 'IT Bridge School SRL', iban: 'RO49 AAAA 1B31 0075 9384 0000', bank: 'BCR' },
            isTest: false,
        });
        expect(res.headers['cache-control']).toBe('no-store');
    });

    it('says it is a test when SmartBill only has a draft', async () => {
        await dataSource.query(`UPDATE invoices SET "fiscalStatus" = 'draft' WHERE id = $1`, [invoice.id]);

        const res = await open(invoice.publicId).expect(200);

        expect(res.body).toMatchObject({ isTest: true });
    });

    it('shows what is left after a payment', async () => {
        await request(app.getHttpServer())
            .post('/payments')
            .set('Authorization', admin.auth)
            .send({ invoiceId: invoice.id, amount: 100, method: 'cash', date: '2026-04-02' })
            .expect(201);

        const res = await open(invoice.publicId).expect(200);

        expect(res.body).toMatchObject({ amount: 350, paid: 100, outstanding: 250 });
    });

    it('hands out the PDF', async () => {
        const res = await request(app.getHttpServer()).get(`/public-invoices/${invoice.publicId}/pdf`).expect(200);

        expect(res.headers['content-type']).toBe('application/pdf');
        expect(res.headers['content-disposition']).toContain('attachment');
        expect((res.body as Buffer).subarray(0, 5).toString()).toBe('%PDF-');
    });

    it.each(['3f2a9c1d-7b1e-4c58-9a36-0d5e8f1b2c47', '1', 'x'])('answers 404 for %s', async (address) => {
        const res = await open(address).expect(404);
        expect(res.body.code).toBe('PUBLIC_INVOICE_NOT_FOUND');
        await request(app.getHttpServer()).get(`/public-invoices/${address}/pdf`).expect(404);
    });

    it('has no page for a month without charge', async () => {
        await dataSource.query(`UPDATE invoices SET status = 'waived', amount = 0 WHERE id = $1`, [invoice.id]);
        await open(invoice.publicId).expect(404);
    });

    it('has no page once the family was erased', async () => {
        await dataSource.query(`UPDATE profiles SET "erasedAt" = now() WHERE id = $1`, [parentId]);
        await open(invoice.publicId).expect(404);
        await request(app.getHttpServer()).get(`/public-invoices/${invoice.publicId}/pdf`).expect(404);
    });

    it('ticks the invoice the office opened in WhatsApp, for the office only', async () => {
        const parent = await registerUser(app, 'parinte');
        await request(app.getHttpServer()).post(`/invoices/${invoice.id}/whatsapp`).expect(401);
        await request(app.getHttpServer()).post(`/invoices/${invoice.id}/whatsapp`).set('Authorization', parent.auth).expect(403);
        await request(app.getHttpServer()).post(`/invoices/${invoice.id}/whatsapp`).set('Authorization', admin.auth).expect(204);

        const list = await request(app.getHttpServer()).get('/invoices?monthIssued=2026-03').set('Authorization', admin.auth).expect(200);
        const [row] = list.body as { contactPhone: string; whatsappOpenedAt: string | null; publicId: string }[];
        expect(row.contactPhone).toBe('+40700000001');
        expect(row.publicId).toBe(invoice.publicId);
        expect(row.whatsappOpenedAt).not.toBeNull();
    });
});
