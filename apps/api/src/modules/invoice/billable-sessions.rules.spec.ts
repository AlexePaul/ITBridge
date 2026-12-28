import { AttendanceType } from 'src/enum/attendance-type.enum';
import { ClassSessionStatus } from 'src/enum/class-session-status.enum';
import { EnrollmentStatus } from 'src/enum/enrollment-status.enum';
import {
    BillableEnrollment,
    BillableMark,
    BillableSession,
    billableSessionsFor,
    notYetStarted,
    unmarkedSessions,
    withPlannedSessions,
} from './billable-sessions.rules';

/**
 * The acceptance of E15/S9, case by case, with the school's own examples where it gave them.
 *
 * The group is "luni la 17:00" in September 2026, whose Mondays fall on the 7th, 14th, 21st and
 * 28th. Ana (1) comes every time, Radu (2) misses one, Maria (3) is on a trial.
 */
const session = (id: number, date: string, overrides: Partial<BillableSession> = {}): BillableSession => ({
    id,
    groupId: 10,
    groupName: 'Scratch',
    date,
    isVacation: false,
    status: ClassSessionStatus.SCHEDULED,
    ...overrides,
});

const mark = (sessionId: number, childId: number, present: boolean, type = AttendanceType.REGULAR): BillableMark => ({
    sessionId,
    childId,
    present,
    type,
});

const enrolled = (childId: number, overrides: Partial<BillableEnrollment> = {}): BillableEnrollment => ({
    childId,
    groupId: 10,
    status: EnrollmentStatus.ACTIVE,
    startDate: '2026-09-01',
    endDate: null,
    trialUntil: null,
    ...overrides,
});

const MONDAYS = [session(1, '2026-09-07'), session(2, '2026-09-14'), session(3, '2026-09-21'), session(4, '2026-09-28')];

describe('billableSessionsFor', () => {
    // QA of 26 September 2026: the worksheet lists a child transferred mid-month under the new
    // group, and every line read as that group's. Each line now names the group whose class it was.
    it("a child moved mid-month has each group's classes, each under its own name", () => {
        const python = (id: number, date: string) => session(id, date, { groupId: 20, groupName: 'Python' });
        const sessions = [session(1, '2026-09-07'), session(2, '2026-09-14'), python(5, '2026-09-23'), python(6, '2026-09-30')];
        const marks = [mark(1, 1, true), mark(2, 1, true), mark(5, 1, true), mark(6, 1, true)];
        const moved = [enrolled(1, { endDate: '2026-09-15', status: EnrollmentStatus.TRANSFERRED }), enrolled(1, { groupId: 20, startDate: '2026-09-16' })];

        const lines = billableSessionsFor(sessions, marks, moved).get(1)?.lines ?? [];

        expect(lines.map((line) => [line.date, line.groupName])).toEqual([
            ['2026-09-07', 'Scratch'],
            ['2026-09-14', 'Scratch'],
            ['2026-09-23', 'Python'],
            ['2026-09-30', 'Python'],
        ]);
    });

    it('a session with no register never happened, so nobody pays for it', () => {
        // Nobody marked the first Monday. Three held, so three each — including Radu, who missed one
        // of the three that were held.
        const marks = [mark(2, 1, true), mark(2, 2, true), mark(3, 1, true), mark(3, 2, false), mark(4, 1, true), mark(4, 2, true)];

        const counts = billableSessionsFor(MONDAYS, marks, [enrolled(1), enrolled(2)]);

        expect(counts.get(1)?.sessions).toBe(3);
        expect(counts.get(2)?.sessions).toBe(3);
    });

    it('a held session is billed to the whole group, present or absent', () => {
        // Radu is marked absent at every one of them. He still owes four: the seat was held.
        const marks = MONDAYS.flatMap((s) => [mark(s.id, 1, true), mark(s.id, 2, false)]);

        expect(billableSessionsFor(MONDAYS, marks, [enrolled(1), enrolled(2)]).get(2)?.sessions).toBe(4);
    });

    it('a register made entirely of absences still counts as held', () => {
        // The case the rule is built around: a class nobody came to is not a class nobody marked.
        const marks = [mark(1, 1, false), mark(1, 2, false)];

        const counts = billableSessionsFor([MONDAYS[0]], marks, [enrolled(1), enrolled(2)]);

        expect(counts.get(1)?.sessions).toBe(1);
        expect(counts.get(2)?.sessions).toBe(1);
    });

    it('a child with a mark on a session counts as held for the whole group, not just for them', () => {
        // The teacher marked only Ana. The session was held; Radu, unmarked, still owes it.
        const counts = billableSessionsFor([MONDAYS[0]], [mark(1, 1, true)], [enrolled(1), enrolled(2)]);

        expect(counts.get(2)?.sessions).toBe(1);
        expect(counts.get(2)?.lines[0]).toMatchObject({ present: null, counted: true });
    });

    describe('vacation sessions', () => {
        // December: two ordinary Mondays, two in the winter break, five children enrolled.
        const december = [
            session(11, '2026-12-07'),
            session(12, '2026-12-14'),
            session(13, '2026-12-21', { isVacation: true }),
            session(14, '2026-12-28', { isVacation: true }),
        ];
        const five = [1, 2, 3, 4, 5].map((id) => enrolled(id));

        it("are billed only to the children marked present — the school's own example", () => {
            const marks = [
                // Two came to the first, four to the second: the group is billed both regardless.
                mark(11, 1, true),
                mark(11, 2, true),
                mark(11, 3, false),
                mark(11, 4, false),
                mark(11, 5, false),
                ...[1, 2, 3, 4].map((child) => mark(12, child, true)),
                mark(12, 5, false),
                // Andrei (1) and Maria (2) came to both vacation sessions.
                mark(13, 1, true),
                mark(13, 2, true),
                mark(14, 1, true),
                mark(14, 2, true),
            ];

            const counts = billableSessionsFor(december, marks, five);

            expect(counts.get(1)?.sessions).toBe(4);
            expect(counts.get(2)?.sessions).toBe(4);
            expect(counts.get(3)?.sessions).toBe(2);
            expect(counts.get(4)?.sessions).toBe(2);
            expect(counts.get(5)?.sessions).toBe(2);
        });

        it('count per session, not per vacation — one hour attended out of two is one', () => {
            const marks = [mark(11, 1, true), mark(12, 1, true), mark(13, 1, true), mark(14, 1, false)];

            const counts = billableSessionsFor(december, marks, [enrolled(1)]);

            expect(counts.get(1)?.sessions).toBe(3);
            expect(counts.get(1)?.lines.map((line) => line.counted)).toEqual([true, true, true, false]);
        });

        it('an absent mark at a vacation session makes it held for others, and not billed to that child', () => {
            // Only Radu was marked, and marked absent. The session was held; he does not pay for it,
            // and Ana — unmarked — does not either, because it is a vacation.
            const marks = [mark(13, 2, false)];

            const counts = billableSessionsFor([december[2]], marks, [enrolled(1), enrolled(2)]);

            expect(counts.get(2)?.sessions).toBe(0);
            expect(counts.get(2)?.lines[0]).toMatchObject({ present: false, counted: false, isVacation: true });
            expect(counts.get(1)?.sessions).toBe(0);
        });

        it('cannot bill a child who is not otherwise billable', () => {
            // A trial child who dropped in on a vacation day: the tick adds on top of an enrolment
            // that is billed anyway, it cannot start a bill.
            const marks = [mark(13, 3, true)];

            expect(billableSessionsFor([december[2]], marks, [enrolled(3, { status: EnrollmentStatus.TRIAL })]).has(3)).toBe(false);
        });
    });

    describe('the enrolment period, not the group column', () => {
        it('a child enrolled on the 20th owes only what came after', () => {
            const marks = MONDAYS.flatMap((s) => [mark(s.id, 1, true), mark(s.id, 2, true)]);

            const counts = billableSessionsFor(MONDAYS, marks, [enrolled(1), enrolled(2, { startDate: '2026-09-20' })]);

            expect(counts.get(2)?.sessions).toBe(2);
            expect(counts.get(2)?.lines.map((line) => line.date)).toEqual(['2026-09-21', '2026-09-28']);
        });

        it('a child who left on the 15th still owes the sessions held while they were in', () => {
            // `WITHDRAWN`, not `ACTIVE` — and still billed for the two Mondays before the 15th. "Only
            // ACTIVE" in the spec means "not a trial", never "forgiven for leaving".
            const marks = MONDAYS.flatMap((s) => [mark(s.id, 1, true)]);

            const counts = billableSessionsFor(MONDAYS, marks, [enrolled(1, { status: EnrollmentStatus.WITHDRAWN, endDate: '2026-09-15' })]);

            expect(counts.get(1)?.sessions).toBe(2);
        });

        it('a child transferred mid-month pays each group for what was held while they were in it', () => {
            const python = [session(21, '2026-09-09', { groupId: 20 }), session(22, '2026-09-23', { groupId: 20 })];
            const marks = [mark(1, 1, true), mark(2, 1, true), mark(3, 9, true), mark(4, 9, true), mark(21, 9, true), mark(22, 1, true)];

            const counts = billableSessionsFor([...MONDAYS, ...python], marks, [
                enrolled(1, { status: EnrollmentStatus.TRANSFERRED, endDate: '2026-09-16' }),
                enrolled(1, { groupId: 20, startDate: '2026-09-17' }),
            ]);

            // Two Mondays in Scratch (7th, 14th), one Wednesday in Python (23rd). Not the 9th.
            expect(counts.get(1)?.sessions).toBe(3);
            expect(counts.get(1)?.lines.map((line) => line.date)).toEqual(['2026-09-07', '2026-09-14', '2026-09-23']);
        });

        it('a trial is never billed', () => {
            const marks = MONDAYS.flatMap((s) => [mark(s.id, 3, true)]);

            expect(billableSessionsFor(MONDAYS, marks, [enrolled(3, { status: EnrollmentStatus.TRIAL })]).has(3)).toBe(false);
        });

        it('an enrolled child with nothing held is still listed, at zero', () => {
            expect(billableSessionsFor(MONDAYS, [], [enrolled(1)]).get(1)).toEqual({ sessions: 0, lines: [] });
        });
    });

    /**
     * The review of 25 September 2026. A row written today says nothing about which side of this
     * evening's class the change fell on, so on the first and the last day the register decides.
     * Ana (1) is marked at every Monday throughout, so each of them is held.
     */
    describe('the days an enrolment starts and ends', () => {
        const everyMonday = MONDAYS.map((s) => mark(s.id, 1, true));

        it('a family who withdrew on the morning of a class day is not billed for that class', () => {
            const counts = billableSessionsFor(MONDAYS, everyMonday, [enrolled(1), enrolled(2, { status: EnrollmentStatus.WITHDRAWN, endDate: '2026-09-14' })]);

            expect(counts.get(2)?.lines.map((line) => line.date)).toEqual(['2026-09-07']);
            expect(counts.get(2)?.sessions).toBe(1);
        });

        it('a family who said at pickup that it was the last class is billed for it', () => {
            // Radu is on the 14th's register: it was taken while he was still in the group.
            const marks = [...everyMonday, mark(2, 2, true)];

            const counts = billableSessionsFor(MONDAYS, marks, [enrolled(1), enrolled(2, { status: EnrollmentStatus.WITHDRAWN, endDate: '2026-09-14' })]);

            expect(counts.get(2)?.sessions).toBe(2);
        });

        it('a child enrolled after a class, on its day, is not billed for it', () => {
            const counts = billableSessionsFor(MONDAYS, everyMonday, [enrolled(1), enrolled(2, { startDate: '2026-09-14' })]);

            expect(counts.get(2)?.lines.map((line) => line.date)).toEqual(['2026-09-21', '2026-09-28']);
        });

        it('a child enrolled before a class, on its day, is billed for it — present or absent', () => {
            const marks = [...everyMonday, mark(2, 2, false)];

            const counts = billableSessionsFor(MONDAYS, marks, [enrolled(1), enrolled(2, { startDate: '2026-09-14' })]);

            expect(counts.get(2)?.sessions).toBe(3);
        });

        it('a child taken out of a group and put back the same day is billed once for that class', () => {
            const marks = [...everyMonday, ...MONDAYS.map((s) => mark(s.id, 2, true))];

            const counts = billableSessionsFor(MONDAYS, marks, [
                enrolled(1),
                enrolled(2, { status: EnrollmentStatus.WITHDRAWN, endDate: '2026-09-14' }),
                enrolled(2, { startDate: '2026-09-14' }),
            ]);

            expect(counts.get(2)?.sessions).toBe(4);
            expect(counts.get(2)?.lines.map((line) => line.date)).toEqual(['2026-09-07', '2026-09-14', '2026-09-21', '2026-09-28']);
        });

        it('a child moved between two classes of the same day is billed for neither', () => {
            // Moved on Monday the 14th, after Python's morning class and before Scratch's evening one:
            // on neither register, so neither group's class of that day is theirs. Read as the last
            // day and the first, both were billed.
            const python = [session(23, '2026-09-14', { groupId: 20 }), session(24, '2026-09-23', { groupId: 20 })];
            const marks = [...everyMonday, mark(1, 2, true), mark(23, 9, true), mark(24, 9, true), mark(24, 2, true)];

            const counts = billableSessionsFor([...MONDAYS, ...python], marks, [
                enrolled(1),
                enrolled(2, { status: EnrollmentStatus.TRANSFERRED, endDate: '2026-09-14' }),
                enrolled(2, { groupId: 20, startDate: '2026-09-14' }),
            ]);

            expect(counts.get(2)?.lines.map((line) => line.date)).toEqual(['2026-09-07', '2026-09-23']);
        });
    });

    /**
     * The review of 25 September 2026: the trial's own class was billed the moment the office
     * decided, because the rule read the status and the status stopped saying "trial".
     */
    describe('a trial that has been decided', () => {
        it('accepted on the same row, is not billed for the trial class', () => {
            const marks = MONDAYS.map((s) => mark(s.id, 3, true));

            const counts = billableSessionsFor(MONDAYS, marks, [enrolled(3, { startDate: '2026-09-05', trialUntil: '2026-09-08' })]);

            expect(counts.get(3)?.lines.map((line) => line.date)).toEqual(['2026-09-14', '2026-09-21', '2026-09-28']);
        });

        it('declined, is not billed at all', () => {
            const marks = [mark(1, 3, true)];

            const counts = billableSessionsFor(MONDAYS, marks, [
                enrolled(3, { status: EnrollmentStatus.WITHDRAWN, startDate: '2026-09-05', endDate: '2026-09-08', trialUntil: '2026-09-08' }),
            ]);

            expect(counts.get(3)?.sessions ?? 0).toBe(0);
        });

        it('moved to another group, is not billed in the group it left', () => {
            const marks = [mark(1, 3, true)];

            const counts = billableSessionsFor(MONDAYS, marks, [
                enrolled(3, { status: EnrollmentStatus.TRANSFERRED, startDate: '2026-09-05', endDate: '2026-09-08', trialUntil: '2026-09-08' }),
            ]);

            expect(counts.get(3)?.sessions ?? 0).toBe(0);
        });

        it('is free for the whole day of the decision, even when the office decided before its class', () => {
            // Charging a class the family was promised free is the worse of the two mistakes.
            const marks = MONDAYS.map((s) => mark(s.id, 3, true));

            const counts = billableSessionsFor(MONDAYS, marks, [enrolled(3, { startDate: '2026-09-05', trialUntil: '2026-09-14' })]);

            expect(counts.get(3)?.sessions).toBe(2);
        });
    });

    describe('what never counts', () => {
        it('a make-up mark neither makes a session held nor bills the visitor', () => {
            // Child 7 was moved in from another group. Their mark is the only one on the session.
            const marks = [mark(1, 7, true, AttendanceType.MAKE_UP)];

            const counts = billableSessionsFor([MONDAYS[0]], marks, [enrolled(1), enrolled(7, { groupId: 30 })]);

            expect(counts.get(1)?.sessions).toBe(0);
            expect(counts.get(7)?.sessions).toBe(0);
        });

        it('a visitor on a vacation day is not billed twice', () => {
            const marks = [mark(13, 1, true), mark(13, 7, true, AttendanceType.MAKE_UP)];

            const counts = billableSessionsFor([session(13, '2026-12-21', { isVacation: true })], marks, [enrolled(1), enrolled(7, { groupId: 30 })]);

            expect(counts.get(7)?.sessions).toBe(0);
        });

        it('a make-up the child came to pays for the vacation class they skipped that week, once', () => {
            const sessions = [
                session(1, '2026-09-07', { isVacation: true }),
                session(2, '2026-09-14', { isVacation: true }),
                session(8, '2026-09-09', { groupId: 20, isVacation: true }),
                session(9, '2026-09-10', { groupId: 20, isVacation: true }),
            ];
            const marks = [mark(1, 1, false), mark(2, 1, false), mark(8, 1, true, AttendanceType.MAKE_UP), mark(9, 1, true, AttendanceType.MAKE_UP)];

            const count = billableSessionsFor(sessions, marks, [enrolled(1)]).get(1);
            expect(count?.sessions).toBe(1);
            expect(count?.lines.map((line) => line.counted)).toEqual([true, false]);
        });

        it('a make-up the child missed too costs nothing', () => {
            const sessions = [session(1, '2026-09-07', { isVacation: true }), session(8, '2026-09-09', { groupId: 20 })];
            const marks = [mark(1, 1, false), mark(8, 1, false, AttendanceType.MAKE_UP)];
            expect(billableSessionsFor(sessions, marks, [enrolled(1)]).get(1)?.sessions).toBe(0);
        });

        it('a cancelled session with a stray mark is still not billed', () => {
            const cancelled = session(1, '2026-09-07', { status: ClassSessionStatus.CANCELLED });

            expect(billableSessionsFor([cancelled], [mark(1, 1, true)], [enrolled(1)]).get(1)?.sessions).toBe(0);
        });
    });
});

describe('withPlannedSessions', () => {
    const estimate = (sessions: BillableSession[], marks: BillableMark[], enrollments: BillableEnrollment[]) =>
        withPlannedSessions(billableSessionsFor(sessions, marks, enrollments), sessions, marks, enrollments);

    it('adds every class of the timetable that has no register yet, and says which ones', () => {
        const count = estimate(MONDAYS, [mark(1, 1, true)], [enrolled(1)]).get(1);

        expect(count?.sessions).toBe(4);
        expect(count?.lines.map((line) => line.planned)).toEqual([false, true, true, true]);
    });

    it('leaves the counts an invoice is made from untouched', () => {
        const marks = [mark(1, 1, true)];
        const counts = billableSessionsFor(MONDAYS, marks, [enrolled(1)]);
        withPlannedSessions(counts, MONDAYS, marks, [enrolled(1)]);

        expect(counts.get(1)?.sessions).toBe(1);
        expect(counts.get(1)?.lines).toHaveLength(1);
    });

    it('leaves out vacation and cancelled classes', () => {
        const sessions = [
            session(1, '2026-09-07'),
            session(2, '2026-09-14', { isVacation: true }),
            session(3, '2026-09-21', { status: ClassSessionStatus.CANCELLED }),
        ];

        expect(estimate(sessions, [], [enrolled(1)]).get(1)?.sessions).toBe(1);
    });

    it("counts only the child's own days: from the first, the last already gone, never a trial", () => {
        expect(estimate(MONDAYS, [], [enrolled(1, { startDate: '2026-09-14' })]).get(1)?.sessions).toBe(3);
        expect(estimate(MONDAYS, [], [enrolled(1, { endDate: '2026-09-21', status: EnrollmentStatus.WITHDRAWN })]).get(1)?.sessions).toBe(2);
        expect(estimate(MONDAYS, [], [enrolled(1, { trialUntil: '2026-09-14' })]).get(1)?.sessions).toBe(2);
        expect(estimate(MONDAYS, [], [enrolled(3, { status: EnrollmentStatus.TRIAL })]).has(3)).toBe(false);
    });
});

describe('unmarkedSessions', () => {
    it('lists the sessions with no register, and not the cancelled ones', () => {
        const withCancelled = [...MONDAYS, session(5, '2026-09-30', { status: ClassSessionStatus.CANCELLED })];
        const marks = [mark(2, 1, true), mark(4, 2, false)];

        expect(unmarkedSessions(withCancelled, marks).map((s) => s.id)).toEqual([1, 3]);
    });

    it('a vacation session is missing its register until every child of the group is on it', () => {
        const vacation = [session(1, '2026-09-07', { isVacation: true })];
        const group = [enrolled(1), enrolled(2), enrolled(3, { status: EnrollmentStatus.TRIAL })];
        expect(unmarkedSessions(vacation, [mark(1, 1, true)], group)).toHaveLength(1);
        expect(unmarkedSessions(vacation, [mark(1, 1, true), mark(1, 2, false)], group)).toEqual([]);
        // Anywhere else one mark bills the whole group, so nothing is lost by a missing one.
        expect(unmarkedSessions([session(1, '2026-09-07')], [mark(1, 1, true)], group)).toEqual([]);
    });

    it('a make-up mark alone does not make a session marked', () => {
        expect(unmarkedSessions([MONDAYS[0]], [mark(1, 7, true, AttendanceType.MAKE_UP)]).map((s) => s.id)).toEqual([1]);
    });
});

/**
 * A class that has not started has no register because it has not happened — the issuing screen of
 * a month still being taught listed it as „fără catalog — nu se facturează nimănui" (QA of
 * 27 September 2026). Judged like every other „a început?": text stamps on the school's clock.
 */
describe('notYetStarted', () => {
    const monday = { date: '2026-10-19', startTime: '16:00:00' };

    it('is a session whose start is still ahead on the school clock', () => {
        expect(notYetStarted(monday, '2026-10-19T15:59')).toBe(true);
        expect(notYetStarted(monday, '2026-10-12T18:00')).toBe(true);
    });

    it('is not one that has begun or is over', () => {
        expect(notYetStarted(monday, '2026-10-19T16:00')).toBe(false);
        expect(notYetStarted(monday, '2026-10-20T09:00')).toBe(false);
    });
});
