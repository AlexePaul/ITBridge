import { INestApplication } from '@nestjs/common';
import { DataSource } from 'typeorm';
import request from 'supertest';
import { App } from 'supertest/types';
import { createAdmin, createClassSession, createFamily, createTestApp, enrolInNewGroup, TestFamily, TestUser, truncateAll } from './helpers';

/**
 * A family's own data, against a real database — E07 S4.
 *
 * The unit spec holds the coverage question: does the export read every table the inventory names.
 * What only the whole stack shows is the one that matters most — that the document a family gets is
 * *theirs*. The payload here is everything the school holds, so a leak is not a field, it is a life.
 */
describe('Privacy export (e2e)', () => {
    let app: INestApplication<App>;
    let dataSource: DataSource;

    let admin: TestUser;
    let ana: TestFamily;
    let bogdan: TestFamily;
    let anaProfileId: number;
    let bogdanProfileId: number;

    beforeAll(async () => {
        ({ app, dataSource } = await createTestApp());
    });

    afterAll(async () => {
        await app.close();
    });

    beforeEach(async () => {
        await truncateAll(dataSource);
        admin = await createAdmin(app, 'admin.export');
        ana = await createFamily(app, 'ana.export');
        bogdan = await createFamily(app, 'bogdan.export');

        anaProfileId = ana.profileId;
        bogdanProfileId = bogdan.profileId;

        const anaChild = await request(app.getHttpServer())
            .post('/children')
            .set('Authorization', admin.auth)
            .send({ firstName: 'Maria', lastName: 'Pop', birthDate: '2016-04-02', parentId: anaProfileId })
            .expect(201);
        await enrolInNewGroup(app, admin, [anaChild.body.id as number]);

        await request(app.getHttpServer())
            .post('/children')
            .set('Authorization', admin.auth)
            .send({ firstName: 'Andrei', lastName: 'Ionescu', birthDate: '2015-09-09', parentId: bogdanProfileId })
            .expect(201);

        await request(app.getHttpServer())
            .post('/invoices')
            .set('Authorization', admin.auth)
            .send({ parentIds: [anaProfileId], dateIssued: '2026-03-01', monthIssued: '2026-03' })
            .expect(201);
    });

    const exportOf = (family: TestFamily) => request(app.getHttpServer()).get(`/privacy/export/${family.profileId}`).set('Authorization', admin.auth);

    /**
     * A line of the school's bank statement, recorded as a payment on the family's invoice through
     * the reconciliation screen (E16/S8) — the only way such a line comes to belong to a family.
     */
    const payFromStatement = async (profileId: number, line: string): Promise<void> => {
        const invoices = await request(app.getHttpServer()).get('/invoices').query({ parentId: profileId }).set('Authorization', admin.auth).expect(200);
        await request(app.getHttpServer())
            .post('/reconciliation/statements')
            .set('Authorization', admin.auth)
            .send({ content: `Data;Nume platitor;Detalii;Referinta;Credit\n${line}` })
            .expect(200);
        const waiting = await request(app.getHttpServer()).get('/reconciliation/lines').set('Authorization', admin.auth).expect(200);
        await request(app.getHttpServer())
            .post(`/reconciliation/lines/${waiting.body.lines[0].id as number}/match`)
            .set('Authorization', admin.auth)
            .send({ invoiceId: invoices.body[0].id as number })
            .expect(200);
    };

    it('gives a family its own record, with the children in it', async () => {
        const res = await exportOf(ana).expect(200);

        expect(res.body.parinte.nume).toBe('ana.export Test');
        expect(res.body.parinte.email).toBe('ana.export@example.com');
        expect(res.body.copii).toHaveLength(1);
        expect(res.body.copii[0].nume).toBe('Maria Pop');
        expect(res.body.copii[0].dataNasterii).toBe('2016-04-02');
        expect(res.body.facturi).toHaveLength(1);
        expect(res.body.facturi[0].luna).toBe('2026-03');
        expect(Date.parse(res.body.generatedAt as string)).not.toBeNaN();
        // The codes a family meets are said in words (QA of 26 September 2026).
        expect(res.body.cont).toBeUndefined();
        expect(res.body.facturi[0].stare).toBe('de plată');
    });

    it('carries the bank line a payment was recorded from, as the bank wrote it', async () => {
        await payFromStatement(anaProfileId, '05.03.2026;POP ELENA;plata martie Maria Pop;RB2026030501;350,00');

        const res = await exportOf(ana).expect(200);

        expect(res.body.facturi[0].plati).toHaveLength(1);
        expect(res.body.facturi[0].plati[0]).toMatchObject({
            suma: 350,
            // Said as a family would read it (QA of 26 September 2026), not as the database stores it.
            metoda: 'transfer bancar',
            stare: 'încasată',
            referinta: 'RB2026030501',
            dinExtras: { data: '2026-03-05', suma: 350, platitor: 'POP ELENA', detalii: 'plata martie Maria Pop', referintaBanca: 'RB2026030501' },
        });
        // Whoever paid, it reached Ana's invoice — so it is Ana's, and nobody else's.
        expect(JSON.stringify((await exportOf(bogdan).expect(200)).body)).not.toContain('POP ELENA');
    });

    /** The whole reason this suite runs against Postgres rather than a mock. */
    it("carries nothing about anybody else's family", async () => {
        const res = await exportOf(ana).expect(200);
        const wholeDocument = JSON.stringify(res.body);

        expect(wholeDocument).not.toContain('Andrei');
        expect(wholeDocument).not.toContain('Ionescu');
        expect(wholeDocument).not.toContain('bogdan.export');
    });

    it('is closed to a caller with no token', async () => {
        await request(app.getHttpServer()).get(`/privacy/export/${anaProfileId}`).expect(401);
    });

    /**
     * A hash is personal data and it is in the inventory as such, but handing it back gives a
     * family nothing and gives anybody who reads the file something to guess against.
     */
    /**
     * The enquiry that started it all, which no link can find: `Lead.profile` is written only by the
     * public trial form, so a family who first telephoned has a row about them and their child that
     * a link-only query does not return. „Everything the school holds about you" has to include the
     * first thing it ever held.
     */
    it('includes the enquiry an admin typed in before the family was on file', async () => {
        const lead = await request(app.getHttpServer())
            .post('/leads')
            .set('Authorization', admin.auth)
            .send({
                parentName: 'Ana Test',
                parentEmail: 'ana.export@example.com',
                childFirstName: 'Maria',
                childLastName: 'Pop',
                childBirthDate: '2016-04-02',
                source: 'phone',
            })
            .expect(201);
        // What the office wrote while working it is part of what the school holds (QA of 27 September 2026).
        await request(app.getHttpServer())
            .patch(`/leads/${lead.body.id as number}`)
            .set('Authorization', admin.auth)
            .send({ notes: 'Sună după ora 18', nextActionAt: '2026-10-12' })
            .expect(200);

        const mine = await exportOf(ana).expect(200);
        const theirs = await exportOf(bogdan).expect(200);

        expect(mine.body.solicitari).toHaveLength(1);
        expect(mine.body.solicitari[0]).toMatchObject({
            copil: 'Maria Pop',
            noteleBiroului: 'Sună după ora 18',
            urmatorulPasLa: '2026-10-12',
            motivulInchiderii: null,
        });
        expect(theirs.body.solicitari).toHaveLength(0);
    });

    it('includes it whatever capitals the office typed the address in', async () => {
        // One mailbox, as registration reads one: `Ana.Export@…` and `ana.export@…` are the same
        // family, and the enquiry was left out of "everything we hold about you".
        await request(app.getHttpServer())
            .post('/leads')
            .set('Authorization', admin.auth)
            .send({
                parentName: 'Ana Test',
                parentEmail: 'Ana.Export@Example.com',
                childFirstName: 'Maria',
                childLastName: 'Pop',
                childBirthDate: '2016-04-02',
                source: 'phone',
            })
            .expect(201);

        const mine = await exportOf(ana).expect(200);

        expect(mine.body.solicitari).toHaveLength(1);
    });

    /**
     * The office typed the family one way and the enquiry another — the same number. Matched as
     * strings before phones were stored in one spelling, the export missed the enquiry and the
     * erasure left it behind.
     */
    it('finds the enquiry whichever way the office wrote the number each time', async () => {
        const family = await request(app.getHttpServer())
            .post('/profiles')
            .set('Authorization', admin.auth)
            .send({ firstName: 'Elena', lastName: 'Vasile', phone: '+40722000111' })
            .expect(201);
        await request(app.getHttpServer())
            .post('/leads')
            .set('Authorization', admin.auth)
            .send({
                parentName: 'Elena Vasile',
                parentPhone: '0722 000 111',
                childFirstName: 'Ioana',
                childLastName: 'Vasile',
                childBirthDate: '2017-05-06',
                source: 'phone',
            })
            .expect(201);

        const res = await request(app.getHttpServer())
            .get(`/privacy/export/${family.body.id as number}`)
            .set('Authorization', admin.auth)
            .expect(200);

        expect(res.body.solicitari).toHaveLength(1);
    });

    it('never returns a credential', async () => {
        const res = await exportOf(ana).expect(200);
        const wholeDocument = JSON.stringify(res.body);

        expect(wholeDocument).not.toContain('passwordHash');
        expect(wholeDocument).not.toContain('tokenHash');
        expect(wholeDocument).not.toContain('$2b$');
    });

    it('answers for a family that has barely started, without inventing anything', async () => {
        const res = await exportOf(bogdan).expect(200);

        expect(res.body.copii).toHaveLength(1);
        expect(res.body.copii[0].inscrieri).toEqual([]);
        expect(res.body.copii[0].prezente).toEqual([]);
        expect(res.body.facturi).toEqual([]);
        expect(res.body.reduceri).toEqual([]);
    });

    it('carries the attendance the school actually recorded', async () => {
        const children = (await request(app.getHttpServer()).get('/children').set('Authorization', admin.auth).expect(200)).body as {
            id: number;
            firstName: string;
            group: { id: number } | null;
        }[];
        const maria = children.find((child) => child.firstName === 'Maria')!;
        const childId = maria.id;
        const groupId = maria.group!.id;
        const sessionId = await createClassSession(dataSource, groupId, { date: '2026-03-04' });

        await request(app.getHttpServer())
            .put(`/attendance/session/${sessionId}/child/${childId}`)
            .set('Authorization', admin.auth)
            .send({ present: true })
            .expect(200);

        const res = await exportOf(ana).expect(200);

        expect(res.body.copii[0].prezente).toEqual([expect.objectContaining({ data: '2026-03-04', prezent: true })]);
    });
});
