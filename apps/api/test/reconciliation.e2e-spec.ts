import { INestApplication } from '@nestjs/common';
import { DataSource } from 'typeorm';
import request from 'supertest';
import { App } from 'supertest/types';
import { createClassSession, createRoom, createTestApp, groupBody, ownProfileId, promoteToAdmin, registerUser, TestUser, truncateAll } from './helpers';
import { Invoice, InvoiceFiscalStatus } from 'src/entities/invoice.entity';
import { Payment } from 'src/entities/payment.entity';
import { OutboxMessage } from 'src/entities/outbox-message.entity';
import { Profile } from 'src/entities/profile.entity';
import { toIsoDate } from 'src/modules/class-session/class-session.dates';

/**
 * The bank statement against the platform — E16/S8's first half, end to end: a CSV shaped like a
 * Romanian bank's export goes in, the lines that pay an invoice are proposed, a person confirms,
 * and each confirmed line becomes a payment through the one door money comes in by.
 */
describe('Reconciling a bank statement (e2e)', () => {
    let app: INestApplication<App>;
    let dataSource: DataSource;
    let admin: TestUser;
    let invoiceAna: Invoice;
    let invoiceMihai: Invoice;

    const MONDAYS = ['2026-10-05', '2026-10-12', '2026-10-19', '2026-10-26'];

    /** Two families, one child each at every October session, and October issued: 350 lei each. */
    const issueOctober = async (): Promise<void> => {
        const roomId = await createRoom(app, admin);
        const group = await request(app.getHttpServer()).post('/groups').set('Authorization', admin.auth).send(groupBody(roomId)).expect(201);
        const sessions = await Promise.all(MONDAYS.map((date) => createClassSession(dataSource, group.body.id as number, { date })));
        for (const [username, firstName, lastName] of [
            ['ana', 'Ana', 'Popescu'],
            ['mihai', 'Mihai', 'Ionescu'],
        ]) {
            const parent = await registerUser(app, username);
            // The names a bank statement would carry; registration's own are placeholders.
            await dataSource.getRepository(Profile).update(await ownProfileId(app, parent), { firstName, lastName });
            const child = await request(app.getHttpServer())
                .post('/children')
                .set('Authorization', parent.auth)
                .send({ parentId: await ownProfileId(app, parent), firstName: 'Copil', lastName, birthDate: '2016-05-04' })
                .expect(201);
            await request(app.getHttpServer())
                .post('/enrollments')
                .set('Authorization', admin.auth)
                .send({ childId: child.body.id, groupId: group.body.id, startDate: '2026-09-01' })
                .expect(201);
            for (const session of sessions) {
                await request(app.getHttpServer())
                    .put(`/attendance/session/${session}/child/${child.body.id as number}`)
                    .set('Authorization', admin.auth)
                    .send({ present: true })
                    .expect(200);
            }
        }
        await request(app.getHttpServer())
            .post('/invoices/issue')
            .set('Authorization', admin.auth)
            .send({ monthIssued: '2026-10', dateIssued: '2026-11-01' })
            .expect(201);
        const invoices = await dataSource.getRepository(Invoice).find({ relations: { parent: true }, order: { id: 'ASC' } });
        invoiceAna = invoices.find((invoice) => invoice.parent.lastName === 'Popescu') as Invoice;
        invoiceMihai = invoices.find((invoice) => invoice.parent.lastName === 'Ionescu') as Invoice;
        // Ana's invoice carries a fiscal number, as if SmartBill had issued it: the reference families write.
        await dataSource.getRepository(Invoice).update(invoiceAna.id, { fiscalStatus: InvoiceFiscalStatus.ISSUED, fiscalSeries: 'ITB', fiscalNumber: '0041' });
    };

    const STATEMENT = [
        'Extras de cont;;;;',
        'Titular:;ITBRIDGE SCHOOL SRL;;;',
        ';;;;',
        'Data tranzactie;Descriere;Debit;Credit;Sold',
        '05.11.2026;"Incasare OP - BUNICA MARIA - plata ITB 0041";;350,00;1.350,00',
        '05.11.2026;Plata furnizor;120,50;;1.229,50',
        '06.11.2026;"IONESCU MIHAI cursuri noiembrie";;350,00;1.579,50',
        '07.11.2026;"Restituire chirie";;1.000,00;2.579,50',
        'Total rulaje;;120,50;1.700,00;',
    ].join('\r\n');

    const importStatement = (content = STATEMENT) =>
        request(app.getHttpServer()).post('/reconciliation/statements').set('Authorization', admin.auth).send({ content });
    const waiting = async () => (await request(app.getHttpServer()).get('/reconciliation/lines').set('Authorization', admin.auth).expect(200)).body;
    const lineAbout = async (text: string) => waiting().then((page) => page.lines.find((line: { description: string }) => line.description.includes(text)));

    beforeAll(async () => {
        ({ app, dataSource } = await createTestApp());
    });

    beforeEach(async () => {
        await truncateAll(dataSource);
        admin = await promoteToAdmin(app, dataSource, await registerUser(app, 'admin'));
        await issueOctober();
    });

    afterAll(async () => {
        await app.close();
    });

    it('keeps the money coming in, says what it could not read, and proposes what it can', async () => {
        const res = await importStatement().expect(200);

        expect(res.body).toMatchObject({ credits: 3, imported: 3, duplicates: 0, debits: 1, recorded: 0, history: 0 });
        expect(res.body.unreadable).toEqual([{ row: 9, problem: 'unreadable_date', cell: 'Total rulaje' }]);
        expect(res.body.columns).toMatchObject({ date: 'Data tranzactie', amount: 'Credit', description: 'Descriere' });
    });

    it('adds nothing the second time the same statement comes in', async () => {
        await importStatement().expect(200);

        const again = await importStatement().expect(200);

        expect(again.body).toMatchObject({ credits: 3, imported: 0, duplicates: 3 });
        expect((await waiting()).counts).toEqual({ waiting: 3, matched: 0, ignored: 0 });
    });

    it('proposes by the fiscal reference whoever paid, and by name and sum otherwise', async () => {
        await importStatement().expect(200);

        const page = await waiting();
        expect(page.sureCount).toBe(1);
        expect(await lineAbout('ITB 0041')).toMatchObject({ suggestion: { invoiceId: invoiceAna.id, confidence: 'reference', overpays: false } });
        expect(await lineAbout('IONESCU')).toMatchObject({ suggestion: { invoiceId: invoiceMihai.id, confidence: 'name' } });
        expect(await lineAbout('chirie')).toMatchObject({ suggestion: null });
    });

    /**
     * SmartBill off, as on stage today: Mihai's invoice has no fiscal number, and its email told the
     * family what to write on the transfer. A line that writes exactly that is as sure as one quoting
     * a fiscal number — it used to fall back to name and sum, and never to the one press.
     */
    it('proposes as sure a line quoting what the invoice email asked for, with no fiscal number', async () => {
        const email = await dataSource.getRepository(OutboxMessage).findOneByOrFail({ dedupeKey: `invoice-issued:${invoiceMihai.id}` });
        const asked = /la detaliile plății scrie (.+?)\.$/m.exec(email.bodyText)?.[1];
        expect(asked).toBe(`factura nr. ${invoiceMihai.id}`);

        await importStatement(['Data tranzactie;Descriere;Debit;Credit;Sold', `08.11.2026;"BUNICA ELENA plata ${asked}";;350,00;350,00`].join('\r\n')).expect(
            200,
        );

        const page = await waiting();
        expect(page.sureCount).toBe(1);
        expect(await lineAbout('BUNICA ELENA')).toMatchObject({
            suggestion: { invoiceId: invoiceMihai.id, confidence: 'reference', overpays: false, paymentReference: asked },
        });
        // The screen names the same words the family was asked for, and the fiscal one where there is one.
        await importStatement().expect(200);
        expect(await lineAbout('ITB 0041')).toMatchObject({ suggestion: { paymentReference: 'factura ITB 0041' } });
    });

    it('records an invoice once when two lines cite it, and leaves the later one to a person', async () => {
        const twice = [
            'Data tranzactie;Descriere;Debit;Credit;Sold',
            '12.11.2026;"POPESCU ANA plata ITB 0041 din nou";;350,00;700,00',
            '05.11.2026;"POPESCU ANA plata ITB 0041";;350,00;350,00',
        ].join('\r\n');
        await importStatement(twice).expect(200);

        expect((await waiting()).sureCount).toBe(1);
        const res = await request(app.getHttpServer()).post('/reconciliation/lines/confirm-suggested').set('Authorization', admin.auth).expect(200);

        expect(res.body).toMatchObject({ confirmed: 1, failed: 0 });
        const recorded = await dataSource.getRepository(Payment).find({ relations: { invoice: true } });
        expect(recorded).toHaveLength(1);
        // The money that came first is the money recorded.
        expect(recorded[0]).toMatchObject({ amount: 350, invoice: { id: invoiceAna.id } });
        expect(toIsoDate(recorded[0].date)).toBe('2026-11-05');
        expect(await lineAbout('din nou')).toMatchObject({ state: 'waiting' });
    });

    it('records the sure ones in one press, as transfers on the day of the statement', async () => {
        await importStatement().expect(200);

        const res = await request(app.getHttpServer()).post('/reconciliation/lines/confirm-suggested').set('Authorization', admin.auth).expect(200);

        expect(res.body).toEqual({ confirmed: 1, failed: 0 });
        const [payment] = await dataSource.getRepository(Payment).find({ relations: { invoice: true } });
        expect(payment).toMatchObject({ amount: 350, method: 'bank_transfer', status: 'succeeded', invoice: { id: invoiceAna.id } });
        // The statement's day, not the day it was imported.
        expect(toIsoDate(payment.date)).toBe('2026-11-05');
        expect(await dataSource.getRepository(Invoice).findOneByOrFail({ id: invoiceAna.id })).toMatchObject({ status: 'paid' });
        // Through the one door money comes in by: the family is told, like any other payment.
        expect(await dataSource.getRepository(OutboxMessage).findOneBy({ dedupeKey: `receipt:${payment.id}` })).not.toBeNull();
        expect((await waiting()).counts).toEqual({ waiting: 2, matched: 1, ignored: 0 });
    });

    it('records a line on the invoice a person picks, and only once', async () => {
        await importStatement().expect(200);
        const line = await lineAbout('IONESCU');

        await request(app.getHttpServer())
            .post(`/reconciliation/lines/${line.id as number}/match`)
            .set('Authorization', admin.auth)
            .send({ invoiceId: invoiceMihai.id })
            .expect(200);
        const again = await request(app.getHttpServer())
            .post(`/reconciliation/lines/${line.id as number}/match`)
            .set('Authorization', admin.auth)
            .send({ invoiceId: invoiceMihai.id })
            .expect(409);

        expect(again.body.code).toBe('STATEMENT_LINE_ALREADY_MATCHED');
        expect(await dataSource.getRepository(Payment).count()).toBe(1);
    });

    // The QA of 26 September 2026: a proposal confirmed from a page opened before the office took the
    // same month in cash recorded 700 on a 350 invoice, and sent two "achitată" receipts.
    it('refuses to pay an invoice twice from a stale proposal, unless the office says it means to', async () => {
        await importStatement().expect(200);
        const line = await lineAbout('IONESCU');
        await request(app.getHttpServer())
            .post('/payments')
            .set('Authorization', admin.auth)
            .send({ invoiceId: invoiceMihai.id, amount: invoiceMihai.amount, method: 'cash', date: '2026-11-05', externalReference: 'CH-1' })
            .expect(201);

        const refused = await request(app.getHttpServer())
            .post(`/reconciliation/lines/${line.id as number}/match`)
            .set('Authorization', admin.auth)
            .send({ invoiceId: invoiceMihai.id })
            .expect(409);
        expect(refused.body.code).toBe('STATEMENT_LINE_EXCEEDS_REMAINDER');
        expect(await dataSource.getRepository(Payment).count()).toBe(1);

        await request(app.getHttpServer())
            .post(`/reconciliation/lines/${line.id as number}/match`)
            .set('Authorization', admin.auth)
            .send({ invoiceId: invoiceMihai.id, acceptOverpayment: true })
            .expect(200);
        expect(await dataSource.getRepository(Payment).count()).toBe(2);
    });

    // E16/S6: the office saw Ana's transfer on the provisional statement and recorded it as announced.
    // The final statement is the same money arriving, not a second payment.
    it('confirms a transfer the office had announced instead of recording it a second time', async () => {
        const announced = await request(app.getHttpServer())
            .post('/payments')
            .set('Authorization', admin.auth)
            .send({
                invoiceId: invoiceAna.id,
                amount: 350,
                method: 'bank_transfer',
                status: 'initiated',
                date: '2026-11-04',
                notes: 'Văzut pe extrasul provizoriu',
            })
            .expect(201);
        await importStatement().expect(200);

        await request(app.getHttpServer()).post('/reconciliation/lines/confirm-suggested').set('Authorization', admin.auth).expect(200);

        const recorded = await dataSource.getRepository(Payment).find();
        expect(recorded).toHaveLength(1);
        // The same row, now money that arrived — on the statement's day, with the office's note kept.
        expect(recorded[0]).toMatchObject({ id: announced.body.id, status: 'succeeded', notes: 'Văzut pe extrasul provizoriu' });
        expect(toIsoDate(recorded[0].date)).toBe('2026-11-05');
        expect(await dataSource.getRepository(Invoice).findOneByOrFail({ id: invoiceAna.id })).toMatchObject({ status: 'paid' });
        expect(await dataSource.getRepository(OutboxMessage).findOneBy({ dedupeKey: `receipt:${announced.body.id as number}` })).not.toBeNull();
        expect(await lineAbout('ITB 0041')).toBeUndefined();
        expect((await waiting()).counts).toEqual({ waiting: 2, matched: 1, ignored: 0 });
    });

    it('sets aside what is not a family paying, and brings it back', async () => {
        await importStatement().expect(200);
        const line = await lineAbout('chirie');

        await request(app.getHttpServer())
            .post(`/reconciliation/lines/${line.id as number}/ignore`)
            .set('Authorization', admin.auth)
            .expect(200);
        expect((await waiting()).counts).toEqual({ waiting: 2, matched: 0, ignored: 1 });

        await request(app.getHttpServer())
            .post(`/reconciliation/lines/${line.id as number}/reopen`)
            .set('Authorization', admin.auth)
            .expect(200);
        expect((await waiting()).counts).toEqual({ waiting: 3, matched: 0, ignored: 0 });
    });

    // Derived, not stored: the line stands where its payment does.
    it('puts a line back in the queue when its payment is deleted', async () => {
        await importStatement().expect(200);
        await request(app.getHttpServer()).post('/reconciliation/lines/confirm-suggested').set('Authorization', admin.auth).expect(200);
        const [payment] = await dataSource.getRepository(Payment).find();

        await request(app.getHttpServer()).delete(`/payments/${payment.id}`).set('Authorization', admin.auth).expect(200);

        expect((await waiting()).counts).toEqual({ waiting: 3, matched: 0, ignored: 0 });
    });

    /**
     * QA of 26 September 2026: a payment made from a line and then reversed left the line under
     * "Înregistrate" with no sign of it, while the invoice was back in arrears — and the line could
     * not be matched again unless the reversed payment was deleted. A reversed payment is not money,
     * so the line waits for a person again; the one press does not redo a match somebody undid.
     */
    it('puts a line back in front of a person when its payment is reversed', async () => {
        await importStatement().expect(200);
        const line = await lineAbout('IONESCU');
        await request(app.getHttpServer())
            .post(`/reconciliation/lines/${line.id as number}/match`)
            .set('Authorization', admin.auth)
            .send({ invoiceId: invoiceMihai.id })
            .expect(200);
        const [payment] = await dataSource.getRepository(Payment).find();

        await request(app.getHttpServer()).put(`/payments/${payment.id}`).set('Authorization', admin.auth).send({ status: 'reversed' }).expect(200);

        const page = await waiting();
        expect(page.counts).toEqual({ waiting: 3, matched: 0, ignored: 0 });
        const back = page.lines.find((row: { id: number }) => row.id === line.id);
        expect(back).toMatchObject({ state: 'waiting', payment: { id: payment.id, status: 'reversed' } });

        await request(app.getHttpServer())
            .post(`/reconciliation/lines/${line.id as number}/match`)
            .set('Authorization', admin.auth)
            .send({ invoiceId: invoiceMihai.id })
            .expect(200);
        expect(await dataSource.getRepository(Payment).count()).toBe(2);
    });

    describe('George, the school’s bank', () => {
        const ANA = 'RO49AAAA1B31007593840000';
        const OWNER = 'RO09BCYP0000001234567890';
        const HEADER =
            "Issuing date of the statement,Account owner,Transaction completion date,Transaction completion hour,Transaction's details,Operation's reference,Debit (amount),Credit (amount),Final accounting balance";
        const row = (reference: number, day: string, amount: string, payer: string, iban: string, details: string) =>
            `28.12.2026,SCOALA,${day},10:00:00,"Referinta 1S${reference}, data valutei ${day}, Plata Instant -Platitor: ${payer}; ${iban}-Beneficiar: SCOALA; RO66BACX0000001234567890-Detalii: ${details}",${reference} Data de valuta ${day},,${amount},`;
        const george = (...rows: string[]) => importStatement([HEADER, ...rows, ',,30.11.2026,,,,,,"8,061.33"'].join('\n')).expect(200);
        const linesOf = async (state: string) =>
            (await request(app.getHttpServer()).get(`/reconciliation/lines?state=${state}`).set('Authorization', admin.auth).expect(200)).body.lines;
        const press = () => request(app.getHttpServer()).post('/reconciliation/lines/confirm-suggested').set('Authorization', admin.auth).expect(200);
        /** November, as October with another month on it: what the family owes next. */
        const november = () =>
            dataSource.getRepository(Invoice).save({ parent: invoiceAna.parent, monthIssued: '2026-11', amount: 350, dateIssued: new Date(2026, 10, 30) });

        it('asks once for a new account, then records its next payment by itself', async () => {
            const first = await george(row(1, '05.11.2026', '350.00', 'POPESCU ANA', ANA, 'octombrie'));
            expect(first.body).toMatchObject({ imported: 1, recorded: 0, unreadable: [] });
            expect((await press()).body).toEqual({ confirmed: 1, failed: 0 });
            const next = await november();

            // The edge day comes again in the next export, and the sum is rounded.
            const second = await george(
                row(1, '05.11.2026', '350.00', 'POPESCU ANA', ANA, 'octombrie'),
                row(2, '05.12.2026', '349.50', 'BUNICA MARIA', ANA, 'curs'),
            );

            expect(second.body).toMatchObject({ imported: 1, duplicates: 1, recorded: 1 });
            expect(await dataSource.getRepository(Invoice).findOneByOrFail({ id: next.id })).toMatchObject({ status: 'paid' });
            const [latest] = await linesOf('matched');
            expect(latest).toMatchObject({ automatic: true, description: 'curs', payment: { invoiceId: next.id } });
        });

        it('asks again after a payment from the account was undone', async () => {
            await george(row(1, '05.11.2026', '350.00', 'POPESCU ANA', ANA, ''));
            await press();
            const [payment] = await dataSource.getRepository(Payment).find();
            await request(app.getHttpServer()).put(`/payments/${payment.id}`).set('Authorization', admin.auth).send({ status: 'reversed' }).expect(200);

            expect((await george(row(2, '06.11.2026', '350.00', 'BUNICA MARIA', ANA, ''))).body).toMatchObject({ recorded: 0 });
            expect((await waiting()).counts).toMatchObject({ waiting: 2 });
        });

        it('asks again after a payment from the account was deleted', async () => {
            await george(row(1, '05.11.2026', '350.00', 'POPESCU ANA', ANA, ''));
            await press();
            const [payment] = await dataSource.getRepository(Payment).find();
            await request(app.getHttpServer()).delete(`/payments/${payment.id}`).set('Authorization', admin.auth).expect(200);

            expect(await waiting()).toMatchObject({ sureCount: 0, counts: { waiting: 1 } });
            expect((await george(row(2, '06.11.2026', '350.00', 'BUNICA MARIA', ANA, ''))).body).toMatchObject({ recorded: 0 });
        });

        it('does not record beside a transfer the office typed in', async () => {
            await george(row(1, '05.11.2026', '350.00', 'POPESCU ANA', ANA, ''));
            await press();
            const next = await november();
            await request(app.getHttpServer())
                .post('/payments')
                .set('Authorization', admin.auth)
                .send({ invoiceId: next.id, amount: 350, method: 'bank_transfer', date: '2026-12-04' })
                .expect(201);
            await dataSource.getRepository(Invoice).save({ parent: invoiceAna.parent, monthIssued: '2026-12', amount: 350, dateIssued: new Date(2026, 11, 1) });

            expect((await george(row(2, '05.12.2026', '350.00', 'POPESCU ANA', ANA, ''))).body).toMatchObject({ recorded: 0 });
            expect((await waiting()).lines[0]).toMatchObject({ suggestion: { sure: false, alreadyTyped: true }, canSetAccountAside: false });
        });

        it('confirms an announced transfer less than a leu apart, at what the bank says', async () => {
            await request(app.getHttpServer())
                .post('/payments')
                .set('Authorization', admin.auth)
                .send({ invoiceId: invoiceAna.id, amount: 350, method: 'bank_transfer', status: 'initiated', date: '2026-11-04' })
                .expect(201);
            await george(row(1, '05.11.2026', '349.50', 'POPESCU ANA', ANA, ''));
            await press();

            const payments = await dataSource.getRepository(Payment).find();
            expect(payments).toEqual([expect.objectContaining({ amount: 349.5, status: 'succeeded' })]);
        });

        it('knows how far the statements reach, and that a term past it needs another', async () => {
            const today = async () => (await request(app.getHttpServer()).get('/overview').set('Authorization', admin.auth).expect(200)).body.statement;
            expect(await today()).toEqual({ waiting: 0, statementNeeded: true });

            expect((await george(row(1, '05.11.2026', '10.00', 'CINEVA', OWNER, ''))).body.through).toBe('2026-11-30');
            expect((await waiting()).through).toBe('2026-11-30');
            expect(await today()).toEqual({ waiting: 1, statementNeeded: false });
        });

        it('sets aside what is older than the first invoice of the platform', async () => {
            const res = await george(row(1, '30.10.2026', '350.00', 'POPESCU ANA', ANA, ''));

            expect(res.body).toMatchObject({ imported: 1, history: 1 });
            expect(await linesOf('ignored')).toEqual([expect.objectContaining({ ignoredReason: 'history' })]);
        });

        it('sets a whole account aside, until one of its lines is brought back', async () => {
            await george(row(1, '05.11.2026', '5000.00', 'PATRON', OWNER, 'aport'));
            const [line] = (await waiting()).lines;
            await request(app.getHttpServer())
                .post(`/reconciliation/lines/${line.id as number}/ignore`)
                .set('Authorization', admin.auth)
                .send({ wholeAccount: true })
                .expect(200);

            expect((await george(row(2, '06.11.2026', '900.00', 'PATRON', OWNER, 'aport'))).body).toMatchObject({ fromSetAsideAccounts: 1 });

            await request(app.getHttpServer())
                .post(`/reconciliation/lines/${line.id as number}/reopen`)
                .set('Authorization', admin.auth)
                .expect(200);
            expect((await george(row(3, '07.11.2026', '900.00', 'PATRON', OWNER, 'aport'))).body).toMatchObject({ fromSetAsideAccounts: 0 });
        });
    });

    it('refuses a file with no header it can read, and saying so', async () => {
        const res = await importStatement('ceva;altceva\n1;2').expect(400);

        expect(res.body.code).toBe('STATEMENT_UNREADABLE');
    });

    it('is not a parent’s to see', async () => {
        const parent = await registerUser(app, 'curios');

        await request(app.getHttpServer()).get('/reconciliation/lines').set('Authorization', parent.auth).expect(403);
    });
});
