import { INestApplication } from '@nestjs/common';
import { NestExpressApplication } from '@nestjs/platform-express';
import { Test } from '@nestjs/testing';
import { DataSource } from 'typeorm';
import * as bcrypt from 'bcrypt';
import request from 'supertest';
import { App } from 'supertest/types';
import { AppModule } from 'src/app.module';
import { S3Service } from 'src/modules/storage/s3.service';
import { PdfService } from 'src/modules/invoice/pdf.service';
import { teachingMonthRange } from 'src/modules/invoice/billing-period.rules';
import { addDays, parseIsoDate, toIsoDate } from 'src/modules/class-session/class-session.dates';
import { ClassSessionService } from 'src/modules/class-session/class-session.service';
import { Role } from 'src/enum/role.enum';
import { Profile } from 'src/entities/profile.entity';
import { User } from 'src/entities/user.entity';
import { setFirstPlatformMonth, setIssuingClock } from 'src/modules/invoice/issuing-clock';
import { RecordingLogger } from 'src/modules/error-report/recording-logger';
import { PARKED_ROUTES_TOKEN } from 'src/common/parked-routes';
import { JSON_BODY_LIMIT } from 'src/config/bootstrap-options';

/**
 * Boots the real application, with guards, routing and Postgres — only S3 and PDF generation are
 * replaced, because they leave the process and have nothing to verify here.
 */
export async function createTestApp(options: { realStorage?: boolean; throttling?: boolean; parked?: boolean; writesTimetable?: boolean } = {}): Promise<{
    app: INestApplication<App>;
    dataSource: DataSource;
}> {
    // `app.listen(0)` opens a single server, on a free port, for the whole lifetime of the suite.
    // The alternative — handing `app.getHttpServer()` straight to supertest — makes supertest spin
    // up an ephemeral server on every call, which turned out to be a source of flaky failures.
    // `realStorage` keeps the actual S3 client and PDF generator, for the one suite that exercises
    // them against MinIO. Everywhere else they are stubbed: they leave the process, and no other
    // test is about them.
    const builder = Test.createTestingModule({ imports: [AppModule] });

    // Trial booking is parked in what is deployed, and still has to work the day it opens: the suites
    // run with it open. The one about the parking keeps the real list.
    if (!options.parked) builder.overrideProvider(PARKED_ROUTES_TOKEN).useValue([]);

    // The suites issue months like October 2026 from registers they write — months the machine's
    // clock has not reached — and a month is only issued once it has been taught (E15 S9). Moved
    // past all of them here; the suite about the rule sets its own day.
    setIssuingClock(() => new Date('2031-01-15T10:00:00Z'));
    // And from before the platform's first month, which has its own test.
    setFirstPlatformMonth('2020-01');

    // Rate limiting is off by default. Suites sign in a handful of times in `beforeEach`, which
    // over a couple of dozen tests goes well past a limit meant for a human at a login form — the
    // throttler would be measuring the test suite, not the behaviour under test. The one suite that
    // is about throttling asks for it.
    process.env.RATE_LIMIT_ENABLED = options.throttling ? 'true' : 'false';
    if (!options.realStorage) {
        builder
            .overrideProvider(S3Service)
            .useValue({
                putObject: jest.fn(),
                // A Buffer, not `undefined`: the controller streams what this returns, so a bare
                // `jest.fn()` turns every stubbed download into a 500 that looks like a real one.
                downloadFile: jest.fn().mockResolvedValue(Buffer.from('%PDF-')),
                isReachable: jest.fn().mockResolvedValue(true),
                // E14's half of the client. The signed URL is a plausible-looking string rather than
                // a real signature: what the suites check is that one is only *issued* after the
                // ownership question has been answered, which is this application's business, not
                // the SDK's.
                presignedDownloadUrl: jest.fn().mockResolvedValue('https://storage.example/signed'),
                presignedUploadUrl: jest.fn().mockResolvedValue('https://storage.example/upload'),
                headObject: jest.fn().mockResolvedValue({ sizeBytes: 1024, contentType: 'video/mp4' }),
                downloadStream: jest.fn(),
                deleteObject: jest.fn(),
            })
            .overrideProvider(PdfService)
            .useValue({ generateInvoicePdf: jest.fn().mockResolvedValue(Buffer.from('%PDF-')) });
    }
    const moduleRef = await builder.compile();

    const app = moduleRef.createNestApplication<NestExpressApplication>();
    app.useBodyParser('json', { limit: JSON_BODY_LIMIT });
    // The application's logger, as `main.ts` installs it (E06 S1): every error line is recorded, so
    // the suites run with the same side effect production has — and the one about it can see it.
    app.useLogger(app.get(RecordingLogger));
    await app.init();
    await app.listen(0);

    // A new group writes its own eight weeks, from the machine's today. The suites say themselves
    // which classes exist, on days of their own, so only the one about the writing keeps it.
    if (!options.writesTimetable) jest.spyOn(app.get(ClassSessionService), 'writeAhead').mockResolvedValue([]);

    const dataSource = app.get(DataSource);
    return { app, dataSource };
}

/** Wipes every table between suites. The schema itself comes from the migrations. */
export async function truncateAll(dataSource: DataSource): Promise<void> {
    const tables = dataSource.entityMetadatas.map((m) => `"${m.tableName}"`).join(', ');
    await dataSource.query(`TRUNCATE ${tables} RESTART IDENTITY CASCADE`);
}

export interface TestUser {
    userId: number;
    username: string;
    accessToken: string;
    refreshToken: string;
    auth: string;
}

/** A family as the office types it in. Families have no account, so there is no token here. */
export interface TestFamily {
    profileId: number;
    name: string;
    email: string;
    phone: string;
}

/**
 * Distinct phone numbers across a whole suite run: `Profile.phone` is unique, and a clash would look
 * like a bug in whatever the suite is actually testing.
 */
let phoneCounter = 0;

/** An office account, signed in. Written straight to the table, as `pnpm admin:create` does. */
export async function createAdmin(app: INestApplication<App>, username = 'admin', password = 'parola123'): Promise<TestUser> {
    const users = app.get(DataSource).getRepository(User);
    const user = await users.save(users.create({ username, passwordHash: await bcrypt.hash(password, 4), role: Role.ADMIN }));
    const res = await request(app.getHttpServer()).post('/auth/login').send({ username, password }).expect(200);
    const { accessToken, refreshToken } = res.body as { accessToken: string; refreshToken: string };
    return { userId: user.id, username, accessToken, refreshToken, auth: `Bearer ${accessToken}` };
}

/** A family with every contact filled in, named after `name`. `overrides` changes one field at a time. */
export async function createFamily(app: INestApplication<App>, name: string, overrides: Partial<Profile> = {}): Promise<TestFamily> {
    phoneCounter += 1;
    const profiles = app.get(DataSource).getRepository(Profile);
    const email = `${name}@example.com`;
    const phone = `+407${String(10_000_000 + phoneCounter).slice(-8)}`;
    const profile = await profiles.save(
        profiles.create({
            firstName: name,
            lastName: 'Test',
            email,
            phone,
            address: 'Str. Exemplu 1, București',
            emergencyContactName: 'Contact Urgență',
            emergencyContactRelation: 'bunica',
            emergencyContactPhone: `+407${String(90_000_000 + phoneCounter).slice(-8)}`,
            ...overrides,
        }),
    );
    return { profileId: profile.id, name, email, phone };
}

/** What a family's SmartBill client looks like in the suites that issue. */
export const SMARTBILL_CLIENT = { name: 'Test Familia', address: 'Str. Exemplu 1', city: 'Sector 6', county: 'Bucuresti' };

/** Says the family's client is in SmartBill: its invoices wait in the queue without one. */
export async function linkSmartBillClient(app: INestApplication<App>, admin: TestUser, parentId: number): Promise<void> {
    await request(app.getHttpServer()).put(`/smartbill-clients/${parentId}`).set('Authorization', admin.auth).send(SMARTBILL_CLIENT).expect(200);
}

/**
 * Creates a location with a single room and returns the room's id.
 *
 * Every group needs a room, so almost every suite needs one of these. The defaults describe one of
 * the school's real addresses; `overrides` is there for the suites that need two locations to tell
 * apart, or a room too small to hold the group they are about to try to put in it.
 */
export async function createRoom(
    app: INestApplication<App>,
    admin: TestUser,
    overrides: { slug?: string; name?: string; roomName?: string; computers?: number } = {},
): Promise<number> {
    const slug = overrides.slug ?? 'drumul-taberei';
    const location = await request(app.getHttpServer())
        .post('/locations')
        .set('Authorization', admin.auth)
        .send({
            name: overrides.name ?? 'Drumul Taberei',
            slug,
            street: 'Strada Valea Oltului 73',
            city: 'București',
            latitude: 44.415847,
            longitude: 26.013556,
        })
        .expect(201);

    const room = await request(app.getHttpServer())
        .post('/rooms')
        .set('Authorization', admin.auth)
        .send({ name: overrides.roomName ?? 'Sala 1', locationId: location.body.id as number, computers: overrides.computers ?? 10 })
        .expect(201);

    return room.body.id as number;
}

/** Another room at the same address, with this many computers — which is how a group gets its seats. */
export async function createRoomBeside(app: INestApplication<App>, admin: TestUser, roomId: number, computers: number): Promise<number> {
    const rooms = await request(app.getHttpServer()).get('/rooms').set('Authorization', admin.auth).expect(200);
    const beside = (rooms.body as { id: number; location: { id: number } }[]).find((room) => room.id === roomId);
    const room = await request(app.getHttpServer())
        .post('/rooms')
        .set('Authorization', admin.auth)
        .send({ name: `Sala ${rooms.body.length + 1}`, locationId: beside?.location.id, computers })
        .expect(201);
    return room.body.id as number;
}

/**
 * Inserts one class session for a group and returns its id.
 *
 * Straight into the database on purpose: attendance is now posted against a session id, but nothing
 * creates sessions over HTTP yet — they come from the generator that reads the group timetable, and
 * that is a separate piece of E12. Date, hours and room are taken from the group, which is exactly
 * what the generator will do. This helper is the seam until an endpoint exists to replace it.
 */
export async function createClassSession(
    dataSource: DataSource,
    groupId: number,
    overrides: { date?: string; status?: 'scheduled' | 'held' | 'cancelled' } = {},
): Promise<number> {
    const rows = await dataSource.query<{ id: number }[]>(
        `INSERT INTO "class_sessions" ("group_id", "date", "startTime", "endTime", "room_id", "status")
         SELECT g."id", $2, g."startTime", g."endTime", g."room_id", $3
         FROM "groups" g WHERE g."id" = $1
         RETURNING "id"`,
        [groupId, overrides.date ?? '2026-03-10', overrides.status ?? 'scheduled'],
    );

    if (rows.length === 0) {
        throw new Error(`No group with id ${groupId}, so there is nothing to hang a class session on`);
    }
    return rows[0].id;
}

/** A complete, valid group body. Spread the overrides in to change one field at a time. */
/**
 * Enrols a child in a group, which is what makes their family billable.
 *
 * Since E11/S4 an invoice counts children with an `ACTIVE` enrolment, not children on file — a
 * trial is free and a child in no group is not attending. Suites that issue invoices therefore have
 * to place their children first; before, a child existing was enough.
 */
export async function enrolChild(
    app: INestApplication<App>,
    admin: TestUser,
    childId: number,
    groupId: number,
    enrolment: Record<string, unknown> = {},
): Promise<void> {
    await request(app.getHttpServer())
        .post('/enrollments')
        .set('Authorization', admin.auth)
        .send({ childId, groupId, ...enrolment })
        .expect(201);
}

/**
 * The Mondays of a teaching month — E15/S9's unit of billing, in the shape a fixture wants.
 *
 * Since S9 an invoice is counted from the registers, so a suite that needs "a family owing 350"
 * can no longer type a 4: it needs four held sessions inside the month, with the child enrolled
 * for them. `teachingMonthRange` decides which weeks the month owns (a week belongs to the month
 * its Monday falls in), and this hands back those Mondays so the suite can hold as many as it
 * means to.
 */
export function teachingMondays(month: string): string[] {
    const { from, to } = teachingMonthRange(month);
    const mondays: string[] = [];
    for (let cursor = parseIsoDate(from); toIsoDate(cursor) <= to; cursor = addDays(cursor, 7)) {
        mondays.push(toIsoDate(cursor));
    }
    return mondays;
}

/**
 * Holds one session of `groupId` on each of `dates`, with every one of `childIds` marked present —
 * the shortest path to a month that bills something.
 *
 * Marked through the register endpoint rather than written to the table, so the rows carry what
 * the real screen writes (`REGULAR`, `present`), and a suite about money never has to know the
 * attendance schema.
 */
export async function holdSessions(
    app: INestApplication<App>,
    dataSource: DataSource,
    admin: TestUser,
    groupId: number,
    childIds: number[],
    dates: string[],
): Promise<number[]> {
    const sessions: number[] = [];
    for (const date of dates) {
        const sessionId = await createClassSession(dataSource, groupId, { date });
        for (const childId of childIds) {
            await request(app.getHttpServer())
                .put(`/attendance/session/${sessionId}/child/${childId}`)
                .set('Authorization', admin.auth)
                .send({ present: true })
                .expect(200);
        }
        sessions.push(sessionId);
    }
    return sessions;
}

/**
 * A room, a group in it, and every one of `childIds` enrolled — the shortest path to a family an
 * invoice can be issued for.
 */
export async function enrolInNewGroup(
    app: INestApplication<App>,
    admin: TestUser,
    childIds: number[],
    overrides: Record<string, unknown> = {},
    enrolment: Record<string, unknown> = {},
): Promise<number> {
    const roomId = await createRoom(app, admin, { slug: `billing-${Math.abs(childIds[0] ?? 0)}`, name: 'Facturare' });
    const group = await request(app.getHttpServer()).post('/groups').set('Authorization', admin.auth).send(groupBody(roomId, overrides)).expect(201);
    const groupId = group.body.id as number;
    for (const childId of childIds) {
        await enrolChild(app, admin, childId, groupId, enrolment);
    }
    return groupId;
}

export function groupBody(roomId: number, overrides: Record<string, unknown> = {}): Record<string, unknown> {
    // A deliberately wide age band. E11/S6 refuses an enrolment whose age falls outside it and asks
    // for confirmation, which is right — but almost no suite is about ages, and a narrow default
    // made a dozen unrelated tests fail on a rule they never mention. Suites that *are* about the
    // band pass their own `minAge` / `maxAge`.
    return { name: 'Scratch Începători', weekday: 1, startTime: '16:00', endTime: '17:30', roomId, minAge: 5, maxAge: 18, ...overrides };
}
