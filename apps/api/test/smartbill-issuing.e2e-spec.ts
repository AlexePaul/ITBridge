import { setFirstPlatformMonth } from 'src/modules/invoice/issuing-clock';
import { INestApplication } from '@nestjs/common';
import { DataSource } from 'typeorm';
import request from 'supertest';
import { App } from 'supertest/types';
import {
    createAdmin,
    createClassSession,
    createFamily,
    createRoom,
    createTestApp,
    groupBody,
    linkSmartBillClient,
    SMARTBILL_CLIENT,
    TestUser,
    truncateAll,
} from './helpers';
import { FAKE_CREDENTIALS, FakeSmartBill } from './fake-smartbill';
import { FiscalIssuingService } from 'src/modules/invoice/fiscal-issuing.service';
import { SmartBillService } from 'src/modules/smartbill/smartbill.service';
import * as smartBillSettings from 'src/modules/smartbill/smartbill.config';
import { ObjectNotFoundError, S3Service } from 'src/modules/storage/s3.service';
import { PdfService } from 'src/modules/invoice/pdf.service';
import { invoicePdfKey } from 'src/modules/invoice/invoice-pdf-key';
import { ArrearsJob } from 'src/modules/invoice/arrears.job';
import { OutboxMessage } from 'src/entities/outbox-message.entity';
import { schoolDay } from 'src/common/school-clock';
import { issuingNow } from 'src/modules/invoice/issuing-clock';
import { Profile } from 'src/entities/profile.entity';
import { Discount } from 'src/entities/discount.entity';
import { FamilyMonthAmount } from 'src/entities/family-month-amount.entity';
import { DiscountType } from 'src/enum/discount-type.enum';
import { Payment } from 'src/entities/payment.entity';
import { Invoice, InvoiceFiscalStatus, InvoiceStatus } from 'src/entities/invoice.entity';
import { FISCAL_LEASE_MS } from 'src/modules/invoice/fiscal-issuing.rules';

/**
 * Issuing through SmartBill — E16/S2 and S3 — against a real database and a fake SmartBill that
 * speaks HTTP, because the cases that matter are the ones where the network misbehaves: a stubbed
 * `fetch` cannot lose an answer after the invoice was written.
 *
 * SmartBill has no sandbox, so this suite is where the queue's promises are held: an answer lost
 * after the invoice was issued never becomes a second invoice, a lock-out stops everything, a
 * refusal waits for a person, and `off` sends nothing at all.
 */
describe('Issuing invoices through SmartBill (e2e)', () => {
    let app: INestApplication<App>;
    let dataSource: DataSource;
    let admin: TestUser;
    let fiscal: FiscalIssuingService;
    let smartBill: SmartBillService;
    let s3: { putObject: jest.Mock; downloadFile: jest.Mock };
    let pdf: { generateInvoicePdf: jest.Mock };
    const fake = new FakeSmartBill();
    const familySeq = { n: 0 };

    const settings = {
        SMARTBILL_USERNAME: FAKE_CREDENTIALS.username,
        SMARTBILL_TOKEN: FAKE_CREDENTIALS.token,
        SMARTBILL_CIF: FAKE_CREDENTIALS.cif,
        SMARTBILL_INVOICE_SERIES: 'ITB',
    };

    const MONDAYS = ['2026-10-05', '2026-10-12', '2026-10-19', '2026-10-26'];

    /** One family with one child, present at all four October sessions: 350 lei. */
    const family = async (groupId: number, sessionIds: number[]): Promise<void> => {
        familySeq.n += 1;
        const parent = await createFamily(app, `familia${familySeq.n}`);
        await linkSmartBillClient(app, admin, parent.profileId);
        const child = await request(app.getHttpServer())
            .post('/children')
            .set('Authorization', admin.auth)
            .send({ parentId: parent.profileId, firstName: `Copil${familySeq.n}`, lastName: 'Test', birthDate: '2016-05-04' })
            .expect(201);
        await request(app.getHttpServer())
            .post('/enrollments')
            .set('Authorization', admin.auth)
            .send({ childId: child.body.id, groupId, startDate: '2026-09-01' })
            .expect(201);
        for (const sessionId of sessionIds) {
            await request(app.getHttpServer())
                .put(`/attendance/session/${sessionId}/child/${child.body.id as number}`)
                .set('Authorization', admin.auth)
                .send({ present: true })
                .expect(200);
        }
    };

    /** Issues October for `families` families and returns their invoices, in id order. */
    const issueOctober = async (families = 1): Promise<Invoice[]> => {
        const roomId = await createRoom(app, admin);
        const group = await request(app.getHttpServer()).post('/groups').set('Authorization', admin.auth).send(groupBody(roomId)).expect(201);
        const sessions = await Promise.all(MONDAYS.map((date) => createClassSession(dataSource, group.body.id as number, { date })));
        for (let i = 0; i < families; i++) await family(group.body.id as number, sessions);

        await request(app.getHttpServer())
            .post('/invoices/issue')
            .set('Authorization', admin.auth)
            .send({ monthIssued: '2026-10', dateIssued: '2026-11-01' })
            .expect(201);
        return dataSource.getRepository(Invoice).find({ order: { id: 'ASC' } });
    };

    const reload = (id: number) => dataSource.getRepository(Invoice).findOneByOrFail({ id });
    const invoiceRequests = () => fake.requests.filter((req) => req.path === '/invoice/v2');
    const minutesFromNow = (minutes: number) => new Date(Date.now() + minutes * 60_000);

    beforeAll(async () => {
        const baseUrl = await fake.start();
        Object.assign(process.env, settings, { SMARTBILL_BASE_URL: baseUrl });
        ({ app, dataSource } = await createTestApp());
        fiscal = app.get(FiscalIssuingService);
        smartBill = app.get(SmartBillService);
        s3 = app.get(S3Service);
        pdf = app.get(PdfService);
    });

    beforeEach(async () => {
        await truncateAll(dataSource);
        fake.reset();
        familySeq.n = 0;
        s3.putObject.mockClear();
        s3.downloadFile.mockReset().mockResolvedValue(Buffer.from('%PDF-'));
        pdf.generateInvoicePdf.mockClear();
        // The lock-out is the service's own memory; one test's ten minutes must not be the next one's.
        (smartBill as unknown as { lockedUntil: number }).lockedUntil = 0;
        process.env.SMARTBILL_MODE = 'live';
        admin = await createAdmin(app, 'admin');
    });

    afterAll(async () => {
        await app.close();
        await fake.stop();
        for (const key of [...Object.keys(settings), 'SMARTBILL_BASE_URL', 'SMARTBILL_MODE']) delete process.env[key];
    });

    describe("in 'off'", () => {
        it('issues as before SmartBill — the local PDF, nothing queued, not one request out', async () => {
            process.env.SMARTBILL_MODE = 'off';
            const [invoice] = await issueOctober();

            const result = await fiscal.drain();

            expect(invoice.fiscalStatus).toBeNull();
            expect(result.stoppedBy).toBe('off');
            expect(fake.requests).toHaveLength(0);
            // E15/S6: drawn on download, not while issuing.
            expect(pdf.generateInvoicePdf).not.toHaveBeenCalled();
            await request(app.getHttpServer()).get(`/invoices/${invoice.id}/pdf`).set('Authorization', admin.auth).expect(200);
            expect(pdf.generateInvoicePdf).toHaveBeenCalledTimes(1);
        });
    });

    describe("in 'live'", () => {
        it('issues the invoice in SmartBill and keeps the series, the number and its PDF', async () => {
            const [invoice] = await issueOctober();
            expect(invoice.fiscalStatus).toBe(InvoiceFiscalStatus.PENDING);
            // E15/S7: no second document with no series and no number.
            expect(pdf.generateInvoicePdf).not.toHaveBeenCalled();

            const result = await fiscal.drain();

            expect(result).toMatchObject({ sent: 1, issued: 1, stoppedBy: null });
            const issued = await reload(invoice.id);
            expect(issued).toMatchObject({ fiscalStatus: InvoiceFiscalStatus.ISSUED, fiscalSeries: 'ITB', fiscalNumber: '0041', fiscalLastError: null });
            expect(issued.fiscalViewUrl).toContain('/documente/extern/');
            expect(fake.issued).toHaveLength(1);
            expect(s3.putObject).toHaveBeenCalledWith(expect.objectContaining({ key: invoicePdfKey(issued), body: Buffer.from('%PDF-1.4 fiscal ITB 0041') }));
        });

        it('never sends a month from before the platform, whatever was left in the queue', async () => {
            await issueOctober();
            setFirstPlatformMonth('2027-01');
            try {
                expect(await fiscal.drain()).toMatchObject({ sent: 0, issued: 0 });
                expect(fake.issued).toHaveLength(0);
            } finally {
                setFirstPlatformMonth('2020-01');
            }
        });

        /**
         * Terms §11.2: the family hears when the invoice is there. In `live` that is when SmartBill
         * gave it a number — the reference a transfer is matched by, and a document to download.
         */
        it('tells the family once the fiscal number is recorded, and not before', async () => {
            const [invoice] = await issueOctober();
            const announced = () =>
                dataSource.query<{ bodyText: string }[]>(`SELECT "bodyText" FROM outbox WHERE "dedupeKey" = $1`, [`invoice-issued:${invoice.id}`]);
            expect(await announced()).toHaveLength(0);

            await fiscal.drain();

            const [message] = await announced();
            expect(message.bodyText).toContain('350 lei');
            expect(message.bodyText).toContain('factura ITB 0041');
            await fiscal.drain({ now: minutesFromNow(60) });
            expect(await announced()).toHaveLength(1);
        });

        it('sends the amount the platform computed, the client as SmartBill has it — and no e-mail or phone', async () => {
            const [invoice] = await issueOctober();
            await fiscal.drain();

            const payload = fake.issued[0].payload as { client: Record<string, unknown>; products: { price: number }[]; isDraft: boolean };
            expect(payload.isDraft).toBe(false);
            expect(payload.products[0].price).toBe(invoice.amount);
            expect(payload.client).toEqual({
                ...SMARTBILL_CLIENT,
                country: 'Romania',
                isTaxPayer: false,
                saveToDb: false,
            });
        });

        it('holds only the invoice of a family with no SmartBill client, and sends it once there is one', async () => {
            const [first, second] = await issueOctober(2);
            const { parent } = await dataSource.getRepository(Invoice).findOneOrFail({ where: { id: first.id }, relations: { parent: true } });
            await dataSource.getRepository(Profile).update(parent.id, { smartBillClient: null });

            expect(await fiscal.drain()).toMatchObject({ issued: 1, refused: 0, stoppedBy: null });
            expect(await reload(first.id)).toMatchObject({ fiscalStatus: InvoiceFiscalStatus.PENDING, fiscalAttempts: 0 });
            expect((await reload(second.id)).fiscalStatus).toBe(InvoiceFiscalStatus.ISSUED);
            const missing = await request(app.getHttpServer()).get('/smartbill-clients/missing').set('Authorization', admin.auth).expect(200);
            expect(missing.body).toEqual([expect.objectContaining({ parentId: parent.id, name: 'Test familia1' })]);

            // Nobody chases a family for an invoice it never got, however late.
            await dataSource.getRepository(Invoice).update(first.id, { dateIssued: new Date(2026, 8, 1) });
            await dataSource.getRepository(Invoice).update(second.id, { dateIssued: new Date(2026, 8, 1) });
            await app.get(ArrearsJob).runFor(new Date(2026, 8, 8));
            await app.get(ArrearsJob).runFor(new Date(2026, 8, 15));
            expect([(await reload(first.id)).status, (await reload(second.id)).status]).toEqual(['pending', 'overdue']);
            const reminders = await dataSource.getRepository(OutboxMessage).find({ where: { profile: { id: parent.id } } });
            expect(reminders.filter((message) => message.dedupeKey?.startsWith('arrears'))).toEqual([]);

            await linkSmartBillClient(app, admin, parent.id);
            const [{ day }] = await dataSource.query(`SELECT "dateIssued"::text AS day FROM invoices WHERE id = $1`, [first.id]);
            expect(day).toBe(schoolDay(issuingNow()));
            await fiscal.drain();
            expect((await reload(first.id)).fiscalStatus).toBe(InvoiceFiscalStatus.ISSUED);
        });

        it('mentions a discount only when the sum came from it, not when the office typed the sum', async () => {
            const [first, second] = await issueOctober(2);
            const families = await dataSource.getRepository(Invoice).find({ relations: { parent: true }, order: { id: 'ASC' } });
            for (const { parent } of families) {
                await dataSource.getRepository(Discount).save({ parent, monthIssued: '2026-10', name: 'Recomandare', type: DiscountType.PERCENT, value: 50 });
            }
            await dataSource.getRepository(FamilyMonthAmount).save({ parent: families[0].parent, monthIssued: '2026-10', amount: first.amount });
            await fiscal.drain();

            expect(fake.issued).toHaveLength(2);
            expect(JSON.stringify(fake.issued[0].payload)).not.toContain('Recomandare');
            expect(JSON.stringify(fake.issued[1].payload)).toContain('Recomandare');
            expect(second.id).toBeGreaterThan(first.id);
        });

        it("hands the family SmartBill's PDF when it was not kept yet", async () => {
            const [invoice] = await issueOctober();
            await fiscal.drain();
            s3.downloadFile.mockRejectedValueOnce(new ObjectNotFoundError(`invoices/2026-10/${invoice.id}.pdf`));

            const res = await request(app.getHttpServer()).get(`/invoices/${invoice.id}/pdf`).set('Authorization', admin.auth).expect(200);

            expect(Buffer.from(res.body as Buffer).toString()).toBe('%PDF-1.4 fiscal ITB 0041');
        });

        it('says the fiscal invoice is not issued yet while it is still queued', async () => {
            const [invoice] = await issueOctober();
            s3.downloadFile.mockRejectedValueOnce(new ObjectNotFoundError(`invoices/2026-10/${invoice.id}.pdf`));

            const res = await request(app.getHttpServer()).get(`/invoices/${invoice.id}/pdf`).set('Authorization', admin.auth).expect(404);
            expect(res.body.code).toBe('FISCAL_INVOICE_NOT_ISSUED_YET');
        });
    });

    describe("in 'draft'", () => {
        it('sends a draft, which takes no number and leaves the series where it was', async () => {
            process.env.SMARTBILL_MODE = 'draft';
            const [invoice] = await issueOctober();

            await fiscal.drain();

            expect(await reload(invoice.id)).toMatchObject({ fiscalStatus: InvoiceFiscalStatus.DRAFT, fiscalNumber: null });
            expect(fake.documents).toEqual([expect.objectContaining({ isDraft: true, number: null })]);
            expect(fake.series.get('ITB')?.nextNumber).toBe(41);
            // A draft is not an invoice: the family still reads the platform's own PDF, drawn
            // on download (E15/S6).
            await request(app.getHttpServer()).get(`/invoices/${invoice.id}/pdf`).set('Authorization', admin.auth).expect(200);
            expect(pdf.generateInvoicePdf).toHaveBeenCalledTimes(1);
        });

        it('never writes to the family: not when it is issued, not when its term passes', async () => {
            process.env.SMARTBILL_MODE = 'draft';
            const [invoice] = await issueOctober();
            await fiscal.drain();

            await dataSource.getRepository(Invoice).update(invoice.id, { dateIssued: new Date(2026, 8, 1) });
            await app.get(ArrearsJob).runFor(new Date(2026, 8, 5));
            await app.get(ArrearsJob).runFor(new Date(2026, 8, 15));

            expect((await reload(invoice.id)).status).toBe('pending');
            const written = await dataSource.getRepository(OutboxMessage).find();
            expect(written.filter((message) => /^(arrears|invoice-issued):/.test(message.dedupeKey ?? ''))).toEqual([]);
        });
    });

    describe('from the drafts to the real invoices', () => {
        const get = (path: string) => request(app.getHttpServer()).get(path).set('Authorization', admin.auth);
        const clear = () => request(app.getHttpServer()).delete('/invoices/drafts/2026-10').set('Authorization', admin.auth).expect(200);
        const drafted = async (families: number) => {
            process.env.SMARTBILL_MODE = 'draft';
            const invoices = await issueOctober(families);
            await fiscal.drain();
            process.env.SMARTBILL_MODE = 'live';
            return invoices;
        };

        it('a draft left behind is no invoice in live: no reference, no PDF even if one was kept, no debt', async () => {
            const [draft] = await drafted(1);

            const [row] = (await get('/invoices?monthIssued=2026-10').expect(200)).body as { paymentReference: string | null }[];
            expect(row.paymentReference).toBeNull();
            const pdfAnswer = await get(`/invoices/${draft.id}/pdf`).expect(404);
            expect((pdfAnswer.body as { code: string }).code).toBe('INVOICE_IS_A_DRAFT');
            expect((await get('/invoices/arrears').expect(200)).body).toEqual([]);
            const sheet = (await get('/invoices/worksheet?monthIssued=2026-10').expect(200)).body as { families: { draft: boolean }[] };
            expect(sheet.families.map((family) => family.draft)).toEqual([true]);
        });

        it('one press clears them, and the month then issues for real at the sum set by hand', async () => {
            const [first] = await drafted(2);
            const { parent } = await dataSource.getRepository(Invoice).findOneOrFail({ where: { id: first.id }, relations: { parent: true } });
            await dataSource.getRepository(FamilyMonthAmount).save({ parent, monthIssued: '2026-10', amount: 123 });

            expect((await clear()).body).toEqual({ deleted: 2, kept: 0 });
            expect(await dataSource.getRepository(Invoice).count()).toBe(0);

            await request(app.getHttpServer())
                .post('/invoices/issue')
                .set('Authorization', admin.auth)
                .send({ monthIssued: '2026-10', dateIssued: '2026-11-01' })
                .expect(201);
            expect(await fiscal.drain()).toMatchObject({ issued: 2, stoppedBy: null });
            const real = await dataSource.getRepository(Invoice).find({ relations: { parent: true } });
            expect(real.every((invoice) => invoice.fiscalStatus === InvoiceFiscalStatus.ISSUED)).toBe(true);
            expect(real.find((invoice) => invoice.parent.id === parent.id)?.amount).toBe(123);
        });

        it('takes the 0-lei rows and what is still queued with them, so no family is left unbilled', async () => {
            process.env.SMARTBILL_MODE = 'draft';
            const [draft, queued, free] = await issueOctober(3);
            const rows = dataSource.getRepository(Invoice);
            await rows.update(draft.id, { fiscalStatus: InvoiceFiscalStatus.DRAFT });
            await rows.update(free.id, { amount: 0, status: InvoiceStatus.WAIVED, fiscalStatus: null });

            // In live a queued row may be a real invoice on its way, so only the other two go.
            process.env.SMARTBILL_MODE = 'live';
            expect((await clear()).body).toEqual({ deleted: 2, kept: 0 });
            expect((await rows.find()).map((invoice) => invoice.id)).toEqual([queued.id]);

            process.env.SMARTBILL_MODE = 'draft';
            expect((await clear()).body).toEqual({ deleted: 1, kept: 0 });
        });

        it('a payment on a draft writes nothing to the family, and its link answers 404 in live', async () => {
            process.env.SMARTBILL_MODE = 'draft';
            const [draft] = await issueOctober();
            await fiscal.drain();
            const row = (await get('/invoices?monthIssued=2026-10').expect(200)).body as { paymentReference: string | null }[];
            expect(row[0].paymentReference).toBeNull();
            await request(app.getHttpServer())
                .post('/payments')
                .set('Authorization', admin.auth)
                .send({ invoiceId: draft.id, amount: 10, method: 'cash', date: '2026-11-02' })
                .expect(201);
            const written = await dataSource.getRepository(OutboxMessage).find();
            expect(written.filter((message) => message.dedupeKey?.startsWith('receipt:'))).toEqual([]);

            process.env.SMARTBILL_MODE = 'live';
            await request(app.getHttpServer()).get(`/public-invoices/${draft.publicId}`).expect(404);
        });

        it('never touches a real invoice, nor a draft with money on it', async () => {
            const [real, draft] = await drafted(2);
            await dataSource.getRepository(Invoice).update(real.id, { fiscalStatus: InvoiceFiscalStatus.ISSUED });
            await dataSource.getRepository(Payment).save({ invoice: { id: draft.id }, amount: 10, date: new Date(2026, 10, 1) });

            expect((await clear()).body).toEqual({ deleted: 0, kept: 1 });
            expect(await dataSource.getRepository(Invoice).count()).toBe(2);
        });
    });

    /**
     * The acceptance of E16/S2: "o eroare de rețea la mijlocul emiterii nu produce nici factură
     * fantomă în platformă, nici document dublu în SmartBill".
     */
    // Boot refuses `live` outside production; this is a backend that got there anyway. The rule is
    // stubbed rather than `NODE_ENV` flipped: under any other value every timer that is off under
    // jest would wake mid-suite.
    describe('a backend that is not production', () => {
        let notProduction: jest.SpyInstance;

        beforeEach(() => {
            notProduction = jest.spyOn(smartBillSettings, 'mayIssueFiscalDocuments').mockReturnValue(false);
        });

        afterEach(() => notProduction.mockRestore());

        it("claims nothing in 'live', and tells the office why", async () => {
            const [invoice] = await issueOctober();

            const result = await fiscal.drain();

            expect(result.stoppedBy).toBe('configuration');
            expect(fake.requests).toHaveLength(0);
            expect(await reload(invoice.id)).toMatchObject({ fiscalStatus: InvoiceFiscalStatus.PENDING, fiscalAttempts: 0 });
            const queue = await request(app.getHttpServer()).get('/invoices/fiscal-queue').set('Authorization', admin.auth).expect(200);
            expect(queue.body.missing).toEqual(['NODE_ENV=production']);
        });

        it("still sends drafts in 'draft'", async () => {
            process.env.SMARTBILL_MODE = 'draft';
            const [invoice] = await issueOctober();

            const result = await fiscal.drain();

            expect(result).toMatchObject({ drafts: 1, stoppedBy: null });
            expect(fake.documents).toHaveLength(1);
            expect(fake.issued).toHaveLength(0);
            expect((await reload(invoice.id)).fiscalStatus).toBe(InvoiceFiscalStatus.DRAFT);
            const queue = await request(app.getHttpServer()).get('/invoices/fiscal-queue').set('Authorization', admin.auth).expect(200);
            expect(queue.body.missing).toEqual([]);
        });
    });

    describe('an answer that never came back', () => {
        it('never becomes a second invoice when SmartBill had issued it — a person confirms the number', async () => {
            const [invoice] = await issueOctober();
            fake.failNext('drop-after-issue');

            expect((await fiscal.drain()).stoppedBy).toBe('unanswered');
            expect(await reload(invoice.id)).toMatchObject({ fiscalStatus: InvoiceFiscalStatus.UNCERTAIN, fiscalExpectedNumber: 41 });

            // While the lease holds, nothing at all is sent: its answer decides what the series means.
            expect((await fiscal.drain()).stoppedBy).toBe('in_flight');
            expect(invoiceRequests()).toHaveLength(1);

            const later = await fiscal.drain({ now: minutesFromNow(3) });
            expect(later.review).toBe(1);
            const review = await reload(invoice.id);
            expect(review.fiscalStatus).toBe(InvoiceFiscalStatus.REVIEW);
            expect(review.fiscalLastError).toContain('numărul 41');
            expect(fake.issued).toHaveLength(1);

            // Nothing more is sent for it, however many passes run.
            await fiscal.drain({ now: minutesFromNow(60) });
            expect(invoiceRequests()).toHaveLength(1);

            const confirmed = await request(app.getHttpServer())
                .post(`/invoices/${invoice.id}/fiscal/confirm`)
                .set('Authorization', admin.auth)
                .send({ number: '0041' })
                .expect(200);
            expect(confirmed.body).toMatchObject({ fiscalStatus: 'issued', fiscalSeries: 'ITB', fiscalNumber: '0041' });
            // The number a person vouched for is when the family hears, as it is for one the queue records.
            const [told] = await dataSource.query<{ bodyText: string }[]>(`SELECT "bodyText" FROM outbox WHERE "dedupeKey" = $1`, [
                `invoice-issued:${invoice.id}`,
            ]);
            expect(told.bodyText).toContain('factura ITB 0041');

            const trail = await request(app.getHttpServer())
                .get(`/audit?entityType=Invoice&entityId=${invoice.id}`)
                .set('Authorization', admin.auth)
                .expect(200);
            expect(JSON.stringify(trail.body)).toContain('ITB 0041');
        });

        it('sends it again, once, when the series shows nothing was issued', async () => {
            const [invoice] = await issueOctober();
            fake.failNext('drop-before-issue');

            await fiscal.drain();
            await fiscal.drain({ now: minutesFromNow(3) });
            expect(await reload(invoice.id)).toMatchObject({ fiscalStatus: InvoiceFiscalStatus.PENDING, fiscalExpectedNumber: null });

            await fiscal.drain({ now: minutesFromNow(10) });

            expect(await reload(invoice.id)).toMatchObject({ fiscalStatus: InvoiceFiscalStatus.ISSUED, fiscalNumber: '0041' });
            expect(fake.issued).toHaveLength(1);
        });

        // Why the series has to be the platform's own: one typed by hand makes the number a guess.
        it('does not guess a number when somebody else issued on the series meanwhile', async () => {
            const [invoice] = await issueOctober();
            fake.failNext('drop-after-issue');
            await fiscal.drain();
            fake.issueByHand('ITB');

            await fiscal.drain({ now: minutesFromNow(3) });

            const review = await reload(invoice.id);
            expect(review.fiscalStatus).toBe(InvoiceFiscalStatus.REVIEW);
            expect(review.fiscalLastError).toContain('nu se poate deduce');
        });

        it('lets a person say it is not there, and then sends it', async () => {
            const [invoice] = await issueOctober();
            fake.failNext('drop-after-issue');
            await fiscal.drain();
            await fiscal.drain({ now: minutesFromNow(3) });
            // Suppose the office looked and deleted the document in SmartBill before answering.
            fake.documents.length = 0;

            await request(app.getHttpServer()).post(`/invoices/${invoice.id}/fiscal/retry`).set('Authorization', admin.auth).expect(200);
            await fiscal.drain({ now: minutesFromNow(4) });

            expect(await reload(invoice.id)).toMatchObject({ fiscalStatus: InvoiceFiscalStatus.ISSUED });
        });
    });

    describe('a refusal', () => {
        it('waits for a person with SmartBill’s own sentence, and goes once they retry', async () => {
            const [invoice] = await issueOctober();
            fake.failNext('refuse');

            const result = await fiscal.drain();

            expect(result.refused).toBe(1);
            const failed = await reload(invoice.id);
            expect(failed.fiscalStatus).toBe(InvoiceFiscalStatus.FAILED);
            expect(failed.fiscalLastError).toBe('Cota tva a produsului Servicii nu a fost gasita pe server!');
            expect(fake.issued).toHaveLength(0);

            await request(app.getHttpServer()).post(`/invoices/${invoice.id}/fiscal/retry`).set('Authorization', admin.auth).expect(200);
            await fiscal.drain();

            expect(await reload(invoice.id)).toMatchObject({ fiscalStatus: InvoiceFiscalStatus.ISSUED, fiscalNumber: '0041' });
        });

        it('cannot be retried into a second document once issued', async () => {
            const [invoice] = await issueOctober();
            await fiscal.drain();

            const res = await request(app.getHttpServer()).post(`/invoices/${invoice.id}/fiscal/retry`).set('Authorization', admin.auth).expect(409);
            expect(res.body.code).toBe('FISCAL_NOT_RETRYABLE');
        });
    });

    describe('the rate limit', () => {
        it('stops the whole queue at a lock-out, without spending the attempt', async () => {
            const invoices = await issueOctober(2);
            fake.failNext('lockout');

            const result = await fiscal.drain();

            expect(result.stoppedBy).toBe('throttled');
            expect(invoiceRequests()).toHaveLength(1);
            for (const invoice of invoices) {
                expect(await reload(invoice.id)).toMatchObject({ fiscalStatus: InvoiceFiscalStatus.PENDING, fiscalAttempts: 0 });
            }

            // Nothing is sent during the ten minutes, not even a read.
            const before = fake.requests.length;
            expect((await fiscal.drain({ now: minutesFromNow(5) })).stoppedBy).toBe('throttled');
            expect(fake.requests).toHaveLength(before);

            const queue = await request(app.getHttpServer()).get('/invoices/fiscal-queue').set('Authorization', admin.auth).expect(200);
            expect(queue.body).toMatchObject({ mode: 'live', counts: { pending: 2 } });
            expect(queue.body.lockedUntil).not.toBeNull();
        });
    });

    describe('a token SmartBill does not accept', () => {
        it('keeps the invoice waiting with its attempt, and says why', async () => {
            const [invoice] = await issueOctober();
            fake.failNext('unauthorised');

            const result = await fiscal.drain();

            expect(result.stoppedBy).toBe('configuration');
            const waiting = await reload(invoice.id);
            expect(waiting).toMatchObject({ fiscalStatus: InvoiceFiscalStatus.PENDING, fiscalAttempts: 0 });
            expect(waiting.fiscalLastError).toContain('Autentificare esuata');
        });
    });

    describe('an invoice with a fiscal document', () => {
        it('cannot have its amount changed, or be deleted, here — only a storno in SmartBill undoes it', async () => {
            const [invoice] = await issueOctober();
            await fiscal.drain();

            const edit = await request(app.getHttpServer()).put(`/invoices/${invoice.id}`).set('Authorization', admin.auth).send({ amount: 1 }).expect(409);
            expect(edit.body.code).toBe('INVOICE_HAS_FISCAL_DOCUMENT');
            const remove = await request(app.getHttpServer()).delete(`/invoices/${invoice.id}`).set('Authorization', admin.auth).expect(409);
            expect(remove.body.code).toBe('INVOICE_HAS_FISCAL_DOCUMENT');
        });

        // The review of 25 September 2026: the status is derived from the payments, never typed —
        // a hand-set `paid` said so on the portal beside a debt on the arrears screen.
        it('refuses a status typed by hand, and keeps its fiscal reference', async () => {
            const [invoice] = await issueOctober();
            await fiscal.drain();

            await request(app.getHttpServer()).put(`/invoices/${invoice.id}`).set('Authorization', admin.auth).send({ status: 'paid' }).expect(400);

            expect(await reload(invoice.id)).toMatchObject({ status: 'pending', fiscalStatus: InvoiceFiscalStatus.ISSUED, fiscalNumber: '0041' });
        });
    });

    describe('many families at once — S3', () => {
        it('issues them one after another on consecutive numbers, and reports the one refused on its own row', async () => {
            const invoices = await issueOctober(3);
            fake.failNext('none', 'refuse');

            const result = await fiscal.drain();

            expect(result).toMatchObject({ sent: 3, issued: 2, refused: 1 });
            const rows = await Promise.all(invoices.map((invoice) => reload(invoice.id)));
            expect(rows.map((row) => row.fiscalStatus)).toEqual([InvoiceFiscalStatus.ISSUED, InvoiceFiscalStatus.FAILED, InvoiceFiscalStatus.ISSUED]);
            expect(rows.map((row) => row.fiscalNumber)).toEqual(['0041', null, '0042']);
            // One series read for the pass, one request per invoice, one PDF per issued one.
            expect(fake.requests.filter((req) => req.path === '/series')).toHaveLength(1);
        });
    });
    describe('an answer whose body never arrives', () => {
        it('is not an issued invoice: the series decides, and a person confirms the number', async () => {
            const [invoice] = await issueOctober();
            fake.failNext('empty-after-issue');

            const first = await fiscal.drain();

            // The 200 came, the body did not: an invoice may exist under a number nobody saw.
            expect(first.stoppedBy).toBe('unanswered');
            expect(await reload(invoice.id)).toMatchObject({ fiscalStatus: InvoiceFiscalStatus.UNCERTAIN, fiscalNumber: null });

            const later = await fiscal.drain({ now: minutesFromNow(3) });

            expect(later.review).toBe(1);
            expect(await reload(invoice.id)).toMatchObject({ fiscalStatus: InvoiceFiscalStatus.REVIEW });
            expect(fake.issued).toHaveLength(1);
        });
    });

    describe('the lease', () => {
        it('counts from when the request goes out, not from when the pass began', async () => {
            await issueOctober(3);
            fake.delayIssues(700);
            fake.failNext('none', 'none', 'drop-before-issue');
            const passStartedAt = Date.now();

            await fiscal.drain();

            const [, , third] = await dataSource.getRepository(Invoice).find({ order: { id: 'ASC' } });
            expect(third.fiscalStatus).toBe(InvoiceFiscalStatus.UNCERTAIN);
            // Two slow requests went up before this one. Stamped from the start of the pass, its
            // lease would have ended two minutes after that, with those seconds already spent.
            expect((third.fiscalNextAttemptAt as Date).getTime()).toBeGreaterThanOrEqual(passStartedAt + FISCAL_LEASE_MS + 1_400);
        });

        it('sends nothing for a row that changed hands before it went up', async () => {
            const [invoice] = await issueOctober();
            // While this pass reads the series, somebody else settles the row and takes it again.
            fake.onNextRequest('/series', async () => {
                await dataSource.getRepository(Invoice).increment({ id: invoice.id }, 'fiscalAttempts', 1);
            });

            const result = await fiscal.drain();

            expect(result.stoppedBy).toBe('in_flight');
            expect(invoiceRequests()).toHaveLength(0);
            expect(fake.issued).toHaveLength(0);
        });
    });

    describe('a correction below zero', () => {
        it('is refused before it could go to SmartBill as a negative price', async () => {
            const [invoice] = await issueOctober();

            await request(app.getHttpServer()).put(`/invoices/${invoice.id}`).set('Authorization', admin.auth).send({ amount: -350 }).expect(400);

            expect((await reload(invoice.id)).amount).toBe(350);
        });
    });

    describe('the rate limit, on a PDF', () => {
        it('is recorded, so nothing calls SmartBill through the ten minutes', async () => {
            const [invoice] = await issueOctober();
            await fiscal.drain();
            const issued = await reload(invoice.id);
            fake.failNextPdf('lockout');

            await expect(smartBill.invoicePdf(issued.fiscalSeries as string, issued.fiscalNumber as string)).rejects.toMatchObject({ kind: 'throttled' });
            expect(smartBill.lockedOutUntil(new Date())).not.toBeNull();
        });
    });
});
