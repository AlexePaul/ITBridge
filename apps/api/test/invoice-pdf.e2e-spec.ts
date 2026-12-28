import { INestApplication } from '@nestjs/common';
import { DataSource } from 'typeorm';
import request from 'supertest';
import { App } from 'supertest/types';
import { createTestApp, enrolInNewGroup, promoteToAdmin, registerUser, truncateAll, TestUser } from './helpers';
import { S3Service } from 'src/modules/storage/s3.service';
import { PdfService } from 'src/modules/invoice/pdf.service';
import { invoicePdfKey } from 'src/modules/invoice/invoice-pdf-key';

/**
 * The one suite that does **not** stub S3 or the PDF generator.
 *
 * Everything else replaces both, because they leave the process. That left roughly 200 lines of
 * PDFKit and the whole S3 client without a single verified run — issuing an invoice simply 500'd
 * locally, so nobody could tell whether it had ever worked. It now runs against MinIO, which speaks
 * the S3 API, so the code path is the real one: same SDK, same PutObject and GetObject.
 */
describe('Invoice PDF, against real object storage (e2e)', () => {
    let app: INestApplication<App>;
    let dataSource: DataSource;
    let admin: TestUser;
    let parentId: number;

    beforeAll(async () => {
        ({ app, dataSource } = await createTestApp({ realStorage: true }));
    });

    afterAll(async () => {
        await app.close();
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

        // An invoice needs an active enrolment behind it now, not merely a child on file (E11/S4).
        await enrolInNewGroup(app, admin, [child.body.id as number]);
    });

    const issue = async (monthIssued: string) => {
        const res = await request(app.getHttpServer())
            .post('/invoices')
            .set('Authorization', admin.auth)
            .send({ parentIds: [parentId], monthIssued, dateIssued: `${monthIssued}-01` });

        if (res.status !== 201) {
            throw new Error(`POST /invoices returned ${res.status}: ${JSON.stringify(res.body)}`);
        }
        return res.body[0] as { id: number; amount: number };
    };

    const download = (id: number) => request(app.getHttpServer()).get(`/invoices/${id}/pdf`).set('Authorization', admin.auth);
    /** The key the row's drawing is kept under — named from the row as the service names it. */
    const keyOf = async (id: number) => {
        const [row] = await dataSource.query<{ monthIssued: string; createdAt: Date }[]>('SELECT "monthIssued", "createdAt" FROM invoices WHERE id = $1', [id]);
        return invoicePdfKey({ id, monthIssued: row.monthIssued, createdAt: row.createdAt });
    };
    const kept = async (id: number) => app.get(S3Service).headObject(await keyOf(id));

    // E15/S6: issuing is database work only. The PDF is drawn from the row when it is downloaded.
    it('issues an invoice without drawing anything yet', async () => {
        const draw = jest.spyOn(app.get(PdfService), 'generateInvoicePdf');
        try {
            const invoice = await issue('2026-03');

            expect(invoice.amount).toBe(350);
            expect(draw).not.toHaveBeenCalled();
        } finally {
            draw.mockRestore();
        }
    });

    it('draws the PDF from the row and keeps nothing where the fiscal one belongs', async () => {
        const invoice = await issue('2026-03');

        const res = await download(invoice.id).expect(200);

        expect((res.body as Buffer).subarray(0, 5).toString()).toBe('%PDF-');
        expect(await kept(invoice.id)).toBeNull();
    });

    it("serves SmartBill's PDF from storage once the invoice is issued there", async () => {
        const invoice = await issue('2026-03');
        await app.get(S3Service).putObject({ key: await keyOf(invoice.id), body: Buffer.from('%PDF-1.4 fiscal'), contentType: 'application/pdf' });
        await dataSource.query(`UPDATE invoices SET "fiscalStatus" = 'issued', "fiscalSeries" = 'ITB', "fiscalNumber" = '0041' WHERE id = $1`, [invoice.id]);

        const res = await download(invoice.id).expect(200);

        expect((res.body as Buffer).toString()).toBe('%PDF-1.4 fiscal');
    });

    it('serves back a real PDF, not an empty file', async () => {
        const invoice = await issue('2026-03');

        const res = await request(app.getHttpServer()).get(`/invoices/${invoice.id}/pdf`).set('Authorization', admin.auth).expect(200);

        const body = res.body as Buffer;
        expect(body.subarray(0, 5).toString()).toBe('%PDF-');
        // A blank page is a few hundred bytes; the fonts alone push a real one well past this.
        expect(body.length).toBeGreaterThan(10_000);
    });

    it('embeds the Roboto fonts, which means glyphs were actually drawn', async () => {
        const invoice = await issue('2026-03');

        const res = await request(app.getHttpServer()).get(`/invoices/${invoice.id}/pdf`).set('Authorization', admin.auth).expect(200);

        const pdf = (res.body as Buffer).toString('binary');
        expect(pdf).toContain('Roboto-Regular');
        expect(pdf).toContain('Roboto-Bold');
    });

    it('resolves its assets without depending on the working directory', async () => {
        // The fonts used to be read from `process.cwd()/src/assets`, which only happened to work
        // because `src/` sits beside `dist/` in a checkout. Jest runs from the package root, so a
        // regression here would show up as a PDF with no embedded fonts rather than as an error.
        const invoice = await issue('2026-03');

        const res = await request(app.getHttpServer()).get(`/invoices/${invoice.id}/pdf`).set('Authorization', admin.auth).expect(200);

        expect((res.body as Buffer).toString('binary')).toContain('BaseFont');
    });

    // Storage used to decide whether a month existed: a failed upload rolled the whole batch back.
    // Since E15/S6 issuing never reaches it, and the document is drawn once storage answers again.
    it('issues a month while storage is down, and draws its PDF once storage is back', async () => {
        const bucket = process.env.AWS_S3_BUCKET;
        process.env.AWS_S3_BUCKET = 'bucket-that-does-not-exist';
        let invoice: { id: number; amount: number };
        try {
            invoice = await issue('2026-04');
        } finally {
            process.env.AWS_S3_BUCKET = bucket;
        }

        expect(invoice.amount).toBe(350);
        const res = await download(invoice.id).expect(200);
        expect((res.body as Buffer).subarray(0, 5).toString()).toBe('%PDF-');
    });
});
