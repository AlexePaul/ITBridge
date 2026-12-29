import type { ISODate, TimeOfDay } from './common';

/**
 * The one screen that answers „cum stăm?" — E21/S1.
 *
 * Every number here is asked of whoever already owns the question: unmarked registers from the
 * timetable, arrears from the invoices, occupancy from the enrolments. Nothing is re-derived, which
 * is why nothing here can drift from the screen it summarises.
 */

/** One of today's classes. */
export interface OverviewSession {
    id: number;
    groupName: string;
    startTime: TimeOfDay;
    endTime: TimeOfDay;
    locationName: string | null;
    /** Who takes it: the substitute, else the group's teacher. */
    teacherName: string | null;
    /** Whether anybody has taken the register — the whole point of the row. */
    marked: boolean;
    /** Every child of the group is on the register, not only the first ones tapped. */
    finished: boolean;
}

/** A register begun in the last week and left with children missing from it. */
export interface OverviewUnfinishedRegister {
    sessionId: number;
    groupName: string;
    date: ISODate;
    startTime: TimeOfDay;
}

/** A group with a seat or less left. Occupancy counts trials, per D7. */
export interface OverviewGroup {
    groupId: number;
    name: string;
    locationName: string | null;
    capacity: number;
    taken: number;
    free: number;
}

export interface Overview {
    /** The school's own day. */
    date: ISODate;
    today: {
        sessions: OverviewSession[];
        marked: number;
        total: number;
    };
    /** Registers still missing from the week behind today. Today is left out: it is work in progress. */
    unmarkedThisWeek: number;
    unfinishedRegisters: OverviewUnfinishedRegister[];
    arrears: {
        /** Families, not invoices: one family with two unpaid months is one phone call. */
        families: number;
        outstanding: number;
        /** Past the point where the platform stops writing and somebody has to phone. */
        over60: number;
    };
    /** The bank side: lines to decide, and whether a due day has passed that no loaded statement reaches. */
    statement: { waiting: number; statementNeeded: boolean };
    groupsNearlyFull: OverviewGroup[];
    /** Uploaded, reviewed by nobody, sent to nobody. */
    projectsAwaitingSend: number;
    /**
     * Whole days the oldest of them has waited; null when none are — E17/S8.
     *
     * Beside the count rather than instead of it: the number says how much work there is, the age
     * says whether anybody is doing it. Five uploaded this afternoon is a normal afternoon; one from
     * Tuesday still here on Friday is the risk E17/S8 names, and a count alone cannot tell them
     * apart.
     */
    projectsAwaitingSendOldestDays: number | null;
    /**
     * Messages that have not reached a family — E17/S5.
     *
     * Three numbers, because a single one hid the worst of the three. The tile used to count only
     * `undeliverable`, so a message the provider permanently refused read as zero, and a dispatcher
     * that had stopped running read as zero twice over: those rows stay `pending`, which looks
     * exactly like a message waiting out its backoff.
     */
    messagesNotDelivered: {
        /** Given up on: the provider refused permanently, or the attempt budget ran out. */
        failed: number;
        /** Never attempted: no address on file, or one nobody has confirmed. */
        undeliverable: number;
        /** Due to go out and still sitting there. Not a status — a clock against `nextAttemptAt`. */
        stuck: number;
        /** The line `stuck` is drawn at, so the screen can name it instead of keeping a second copy. */
        stuckAfterMinutes: number;
    };
    /** Active enrolments with no signed contract on file — E07/S8. A child in a room nobody has the paper for. */
    enrollmentsWithoutContract: number;
    /**
     * The leads somebody has to phone — E20/S3's lists, counted by the lead module. `toCall` counts
     * leads, not list entries: one family on two lists is one call.
     */
    leads: {
        toCall: number;
        /** Trials held with no decision. */
        undecided: number;
        /** Families who asked and found no seat. */
        noSeats: number;
    };
}
