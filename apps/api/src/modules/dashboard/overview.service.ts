import { Injectable } from '@nestjs/common';
import { InjectRepository } from '@nestjs/typeorm';
import { Repository } from 'typeorm';
import { Group } from 'src/entities/group.entity';
import { User } from 'src/entities/user.entity';
import { ApprovalStatus } from 'src/enum/approval-status.enum';
import { ProjectService } from 'src/modules/project/project.service';
import { Role } from 'src/enum/role.enum';
import { ClassSessionService } from 'src/modules/class-session/class-session.service';
import { EnrollmentService } from 'src/modules/enrollment/enrollment.service';
import { ReconciliationService } from 'src/modules/reconciliation/reconciliation.service';
import { ArrearsService } from 'src/modules/invoice/arrears.service';
import { LeadService } from 'src/modules/lead/lead.service';
import { DeliveryLogService } from 'src/modules/mail/delivery-log.service';
import { OutboxHealth } from 'src/modules/mail/outbox-health.rules';
import { addDays, toIsoDate, parseIsoDate } from 'src/modules/class-session/class-session.dates';
import { schoolDay } from 'src/common/school-clock';
import { ClassSessionStatus } from 'src/enum/class-session-status.enum';

/** One of today's classes, as the overview shows it. */
export interface OverviewSession {
    id: number;
    groupName: string;
    startTime: string;
    endTime: string;
    locationName: string | null;
    /** Whether anybody has taken the register. The whole point of the row. */
    marked: boolean;
    /** Every child of the group is on the register, not only the first ones tapped. */
    finished: boolean;
}

/** A register begun in the last week and left with children missing from it. */
export interface OverviewUnfinishedRegister {
    sessionId: number;
    groupName: string;
    date: string;
    startTime: string;
}

/** A group with no room left, or nearly none. */
export interface OverviewGroup {
    groupId: number;
    name: string;
    locationName: string | null;
    capacity: number;
    taken: number;
    free: number;
}

export interface Overview {
    /** The school's own day, `YYYY-MM-DD`. */
    date: string;
    today: {
        sessions: OverviewSession[];
        marked: number;
        total: number;
    };
    /** Registers still missing from the week behind today. The backlog, not today's pending work. */
    unmarkedThisWeek: number;
    unfinishedRegisters: OverviewUnfinishedRegister[];
    arrears: {
        families: number;
        outstanding: number;
        /** Past the point where the platform stops writing and somebody has to phone. */
        over60: number;
    };
    /** The bank side: lines to decide, and whether a due day has passed that no loaded statement reaches. */
    statement: { waiting: number; statementNeeded: boolean };
    /** Groups with a seat or less left, fullest first. */
    groupsNearlyFull: OverviewGroup[];
    /** Uploaded, reviewed by nobody, sent to nobody. */
    projectsAwaitingSend: number;
    /**
     * Whole days the oldest of them has waited; null when none are. E17/S8.
     *
     * Beside the count rather than instead of it, because the two say different things: the number
     * is how much work there is, the age is whether anybody is doing it.
     */
    projectsAwaitingSendOldestDays: number | null;
    /** Families who registered and are waiting to be let in. */
    pendingApprovals: number;
    /**
     * Messages that have not reached a family — E17/S5.
     *
     * Three numbers rather than one, because they need three different people: `failed` and
     * `undeliverable` are rows somebody has to look at, while `stuck` says the queue itself has
     * stopped moving and is the only one of the three that is nobody's message in particular.
     */
    messagesNotDelivered: OutboxHealth;
    /** Active enrolments with no contract on file — E07/S8. Asked of `EnrollmentService.withoutContract`. */
    enrollmentsWithoutContract: number;
    /**
     * The leads somebody has to phone — E20/S3's lists, counted. Asked of `LeadService.followUp`, the
     * read the office's daily email is made of, so the tile and the email cannot disagree.
     */
    leads: {
        /** Distinct leads on any of the lists: one family on two of them is one call. */
        toCall: number;
        /** Trials held with no decision — a seat, a teacher and an hour already given. */
        undecided: number;
        /** Families who asked and found no seat. */
        noSeats: number;
    };
}

/**
 * The one screen that answers "cum stăm?" — E21/S1.
 *
 * **Every number here is asked of whoever already owns the question.** Unmarked registers come from
 * `ClassSessionService.findUnmarkedSessions`, which the daily reminder also uses; arrears from
 * `ArrearsService.list`, which derives from succeeded payments; occupancy from
 * `EnrollmentService.occupancyOf`, which counts trials as seats (D7). Re-deriving any of them here
 * would create a second definition, and the second definition is always the one that drifts —
 * usually the one on the screen somebody glances at, precisely because nobody checks a glance.
 *
 * Read-only, and nothing here writes or schedules. It is four screens' worth of "who is stuck",
 * collapsed into one look.
 */
@Injectable()
export class OverviewService {
    constructor(
        @InjectRepository(Group) private readonly groupRepository: Repository<Group>,
        @InjectRepository(User) private readonly userRepository: Repository<User>,
        private readonly classSessions: ClassSessionService,
        private readonly enrollments: EnrollmentService,
        private readonly arrears: ArrearsService,
        private readonly projects: ProjectService,
        private readonly deliveries: DeliveryLogService,
        private readonly leads: LeadService,
        private readonly reconciliation: ReconciliationService,
    ) {}

    async build(today: Date = new Date()): Promise<Overview> {
        // The school's day, not the server's: between 00:00 and 03:00 in Bucharest a server on UTC
        // still reads yesterday, and the tile showed yesterday's classes as today's.
        const date = schoolDay(today);
        const day = parseIsoDate(date);

        const [
            sessions,
            unmarked,
            unfinished,
            arrearsRows,
            groupsNearlyFull,
            pendingProjects,
            pendingApprovals,
            messagesNotDelivered,
            withoutContract,
            followUp,
        ] = await Promise.all([
            // The admin view of the day: `findSessions` narrows for a parent and not for an admin,
            // and this endpoint is admin-only, so it sees the whole school.
            this.classSessions.findSessions({ dateFrom: date, dateTo: date }, Role.ADMIN, 0),
            // The week behind today, today excluded: what is missing from the day in progress is
            // not a backlog, it is work still being done.
            this.classSessions.findUnmarkedSessions({ dateFrom: toIsoDate(addDays(day, -7)), dateTo: toIsoDate(addDays(day, -1)) }),
            // Today too: a register begun and left is not one somebody is going to get to.
            this.classSessions.findUnfinishedRegisters({ dateFrom: toIsoDate(addDays(day, -7)), dateTo: date }),
            this.arrears.list(today),
            this.nearlyFullGroups(),
            // Asked of the service that owns the question, not counted here. A report deriving
            // its own definition of "waiting" is the second definition that eventually diverges
            // from the group screen's — and this one now carries an age, which a `count` cannot.
            this.projects.pendingSummary(today),
            this.userRepository.count({ where: { role: Role.PARENT, approvalStatus: ApprovalStatus.PENDING } }),
            // Asked of the mail module, not counted here: E21's rule, and the reason this
            // tile was wrong. It counted `undeliverable` alone, so a message the provider
            // permanently refused — and a queue that had stopped running altogether — both
            // showed as zero on a tile labelled „Mesaje nelivrate".
            this.deliveries.health(today),
            // E07/S8: the enrolments the office has no signed contract for. The list is the
            // enrolment module's; the tile only counts what it is handed.
            this.enrollments.withoutContract(),
            // E20/S3: the lead module owns "who needs a call"; the tile counts what it is handed.
            this.leads.followUp(today),
        ]);

        // A cancelled class is not one of today's, and it can never be marked: counted here it showed
        // "0 din N marcate" and a „Nemarcată" badge on every class of a day off (review of 25
        // September 2026). `findUnmarkedSessions`, which owns "unmarked", already leaves them out.
        const held = sessions.filter((session) => session.status !== ClassSessionStatus.CANCELLED);
        const unfinishedIds = new Set(unfinished.map((session) => session.id));
        const todaySessions: OverviewSession[] = held.map((session) => ({
            id: session.id,
            groupName: session.group?.name ?? 'Grupă necunoscută',
            startTime: session.startTime,
            endTime: session.endTime,
            locationName: session.room?.location?.name ?? null,
            marked: session.hasAttendance,
            finished: session.hasAttendance && !unfinishedIds.has(session.id),
        }));

        return {
            date,
            today: {
                sessions: todaySessions,
                marked: todaySessions.filter((session) => session.marked).length,
                total: todaySessions.length,
            },
            unmarkedThisWeek: unmarked.length,
            unfinishedRegisters: unfinished
                .filter((session) => toIsoDate(session.date) < date)
                .map((session) => ({
                    sessionId: session.id,
                    groupName: session.group?.name ?? 'Grupă necunoscută',
                    date: toIsoDate(session.date),
                    startTime: session.startTime,
                })),
            arrears: {
                families: new Set(arrearsRows.map((row) => row.parentId)).size,
                outstanding: Math.round(arrearsRows.reduce((sum, row) => sum + row.outstanding, 0) * 100) / 100,
                // Families, not invoices: the screen reads it as calls to make, and one family two
                // months behind is one call (E21).
                over60: new Set(arrearsRows.filter((row) => row.bucket === 'over_60').map((row) => row.parentId)).size,
            },
            statement: await this.reconciliation.officeWork(arrearsRows),
            groupsNearlyFull,
            projectsAwaitingSend: pendingProjects.total,
            projectsAwaitingSendOldestDays: pendingProjects.oldestDays,
            pendingApprovals,
            messagesNotDelivered,
            enrollmentsWithoutContract: withoutContract.length,
            leads: { toCall: followUp.toCall, undecided: followUp.undecided.length, noSeats: followUp.noSeats.length },
        };
    }

    /**
     * Active groups with a seat or less left, fullest first.
     *
     * One `occupancyOf` per group rather than one clever query, because `occupancyOf` is where "a
     * seat is taken" is defined — trials count, which is D7 — and a query written here would be a
     * second answer to that. The school has a dozen groups; the cost is a dozen small counts once
     * per page load, and correctness is worth more than that.
     */
    private async nearlyFullGroups(): Promise<OverviewGroup[]> {
        const groups = await this.groupRepository.find({
            where: { isActive: true },
            relations: { room: { location: true } },
        });

        const rows: OverviewGroup[] = [];
        for (const group of groups) {
            const occupancy = await this.enrollments.occupancyOf(group.id);
            if (occupancy.free > 1) continue;
            rows.push({
                groupId: group.id,
                name: group.name,
                locationName: group.room?.location?.name ?? null,
                capacity: occupancy.capacity,
                taken: occupancy.taken,
                free: occupancy.free,
            });
        }
        return rows.sort((a, b) => a.free - b.free || a.name.localeCompare(b.name));
    }
}
