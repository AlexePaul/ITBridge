import { BadRequestException, ConflictException, Injectable, Logger, NotFoundException } from '@nestjs/common';
import { InjectDataSource, InjectRepository } from '@nestjs/typeorm';
import { DataSource, EntityManager, In, Not, Repository } from 'typeorm';
import { NonTeachingPeriod } from 'src/entities/non-teaching-period.entity';
import { ClassSession } from 'src/entities/class-session.entity';
import { Group } from 'src/entities/group.entity';
import { Location } from 'src/entities/location.entity';
import { Invoice } from 'src/entities/invoice.entity';
import { teachingMonthOf } from 'src/modules/invoice/billing-period.rules';
import { lockInvoiceMonths } from 'src/modules/invoice/invoice-month-lock';
import { ClassSessionStatus } from 'src/enum/class-session-status.enum';
import { schoolDay } from 'src/common/school-clock';
import { addDays, isoWeekday, parseIsoDate, toIsoDate } from './class-session.dates';
import { vacationTick } from './vacation-tick';
import { ReplacementService } from 'src/modules/attendance/replacement.service';
import { romanianDateRange } from 'src/modules/mail/romanian-date';

/**
 * The days on which the school does not teach — E12/S2.
 *
 * Two jobs, and the second is the one that makes the first worth having: keeping the list, and
 * making the timetable obey it. A calendar nothing reads is a calendar nobody maintains.
 */

/** What adding a period would do, before it is added. */
export interface NonTeachingImpact {
    /** Sessions already on the timetable that fall inside the period. */
    affected: { id: number; date: string; groupId: number; groupName: string }[];
    /** Per group, so the screen can say "grupa de luni pierde 2 ședințe". */
    byGroup: { groupId: number; groupName: string; count: number; dates: string[] }[];
}

/** A class that would have been held on a day, had the calendar not closed it. */
export interface ClosedClass {
    groupId: number;
    groupName: string;
    /** `HH:mm`. */
    startTime: string;
    /** The period that closes the day, as the office named it. */
    period: string;
}

const CANCELLED_BY = 'Anulată automat: ';

/** The note a closed period leaves on the classes it cancels, and what finds them when it is removed. */
const cancelledBy = (name: string): string => `${CANCELLED_BY}${name}`;

@Injectable()
export class NonTeachingPeriodService {
    private readonly logger = new Logger('NonTeaching');

    constructor(
        @InjectRepository(NonTeachingPeriod) private readonly periodRepository: Repository<NonTeachingPeriod>,
        @InjectRepository(ClassSession) private readonly classSessionRepository: Repository<ClassSession>,
        @InjectRepository(Location) private readonly locationRepository: Repository<Location>,
        @InjectDataSource() private readonly dataSource: DataSource,
        private readonly replacements: ReplacementService,
    ) {}

    async findAll(): Promise<NonTeachingPeriod[]> {
        return this.periodRepository.find({ relations: { location: true }, order: { startDate: 'ASC' } });
    }

    /**
     * Every date in a range on which nobody teaches, as `YYYY-MM-DD`, for one location.
     *
     * Returned as a `Set` because the callers ask "is this day one of them?" once per candidate
     * date, and a range of eight weeks against a dozen periods is otherwise a nested loop written
     * out longhand.
     *
     * A period with no location applies everywhere, so it is always included. A holiday with
     * optional classes is not here: the groups meet through it (`optionalDatesIn`).
     */
    async datesIn(from: Date, until: Date, locationId?: number | null): Promise<Set<string>> {
        return this.datesOf(false, from, until, locationId);
    }

    /** The dates on which the classes run but are optional: written on the timetable with the vacation tick. */
    async optionalDatesIn(from: Date, until: Date, locationId?: number | null, manager?: EntityManager): Promise<Set<string>> {
        return this.datesOf(true, from, until, locationId, manager);
    }

    private async datesOf(classesOptional: boolean, from: Date, until: Date, locationId?: number | null, manager?: EntityManager): Promise<Set<string>> {
        return new Set((await this.namesByDate(classesOptional, from, until, locationId, manager)).keys());
    }

    /** Each covered day, with the name of a period covering it. */
    private async namesByDate(
        classesOptional: boolean,
        from: Date,
        until: Date,
        locationId?: number | null,
        manager?: EntityManager,
    ): Promise<Map<string, string>> {
        const repository = manager ? manager.getRepository(NonTeachingPeriod) : this.periodRepository;
        const qb = repository
            .createQueryBuilder('period')
            .leftJoin('period.location', 'location')
            .addSelect(['location.id'])
            .andWhere('period.classesOptional = :classesOptional', { classesOptional })
            .andWhere('period.startDate <= :until', { until: toIsoDate(addDays(until, -1)) })
            .andWhere('period.endDate >= :from', { from: toIsoDate(from) });
        if (locationId !== undefined && locationId !== null) {
            qb.andWhere('(location.id IS NULL OR location.id = :locationId)', { locationId });
        }

        const dates = new Map<string, string>();
        for (const period of await qb.getMany()) {
            let cursor = parseIsoDate(period.startDate);
            const last = parseIsoDate(period.endDate);
            while (cursor <= last) {
                dates.set(toIsoDate(cursor), period.name);
                cursor = addDays(cursor, 1);
            }
        }
        return dates;
    }

    /**
     * The classes a closed period takes from one day, by hour.
     *
     * A closed day leaves two different traces: a period added after the timetable was written
     * cancelled the row, and one added before it left no row at all. Left out are the classes nobody
     * has to be told about: one already put on another day (its row carries this day in
     * `scheduledFor`), one the office called off itself, and one of a group with no children.
     */
    async classesClosedOn(day: string): Promise<ClosedClass[]> {
        const date = parseIsoDate(day);
        const groups = await this.dataSource.manager
            .createQueryBuilder(Group, 'group')
            .innerJoinAndSelect('group.room', 'room')
            .innerJoinAndSelect('room.location', 'location')
            .andWhere('group.isActive = true')
            .andWhere(
                `EXISTS (
                    SELECT 1 FROM enrollments member
                    WHERE member.group_id = group.id AND member."startDate" <= :day
                      AND (member."endDate" IS NULL OR member."endDate" > :day)
                )`,
                { day },
            )
            .getMany();
        const rows = await this.classSessionRepository.find({
            where: [{ date }, { scheduledFor: date }],
            relations: { group: true, room: { location: true } },
        });

        const closed: ClosedClass[] = [];
        for (const group of groups) {
            const ofGroup = rows.filter((row) => row.group.id === group.id);
            const row = ofGroup.find((candidate) => toIsoDate(candidate.date) === day);
            // The calendar's note stands alone; with more under it, somebody has since put the class
            // back or called it off by hand, and the families were written to.
            const missing = row
                ? row.status === ClassSessionStatus.CANCELLED && (row.notes ?? '').startsWith(CANCELLED_BY) && !row.notes?.includes('\n')
                : ofGroup.length === 0 && isoWeekday(date) === group.weekday;
            if (!missing) continue;

            const locationId = (row?.room ?? group.room).location.id;
            const period = (await this.namesByDate(false, date, addDays(date, 1), locationId)).get(day);
            if (period === undefined) continue;
            closed.push({ groupId: group.id, groupName: group.name, startTime: (row ?? group).startTime.slice(0, 5), period });
        }
        return closed.sort((a, b) => a.startTime.localeCompare(b.startTime) || a.groupName.localeCompare(b.groupName));
    }

    /**
     * What a period would hit, without writing anything.
     *
     * This is the whole safety story for a screen where one mistyped date silently removes classes.
     * A typo shows up here as "grupa de luni pierde 8 ședințe" rather than as a gap somebody notices
     * in January.
     */
    async impactOf(input: { startDate: string; endDate: string; locationId?: number | null }): Promise<NonTeachingImpact> {
        this.assertOrdered(input.startDate, input.endDate);

        const qb = this.classSessionRepository
            .createQueryBuilder('session')
            .leftJoinAndSelect('session.group', 'group')
            .leftJoin('session.room', 'room')
            .leftJoin('room.location', 'location')
            .where('session.date BETWEEN :start AND :end', { start: input.startDate, end: input.endDate })
            .andWhere('session.status = :status', { status: ClassSessionStatus.SCHEDULED })
            // A class with marks against it happened, whatever the calendar now says about the day —
            // the same line `cancelSession` draws. Cancelled, it would drop out of the month's count
            // (E15/S9) with its children marked present in it.
            .andWhere('NOT EXISTS (SELECT 1 FROM attendances marked WHERE marked.class_session_id = session.id)')
            .orderBy('session.date', 'ASC');

        if (input.locationId) {
            qb.andWhere('location.id = :locationId', { locationId: input.locationId });
        }

        const sessions = await qb.getMany();

        const byGroup = new Map<number, { groupId: number; groupName: string; count: number; dates: string[] }>();
        for (const session of sessions) {
            const groupId = session.group?.id ?? 0;
            const entry = byGroup.get(groupId) ?? { groupId, groupName: session.group?.name ?? 'Grupă necunoscută', count: 0, dates: [] };
            entry.count += 1;
            entry.dates.push(toIsoDate(session.date));
            byGroup.set(groupId, entry);
        }

        return {
            affected: sessions.map((session) => ({
                id: session.id,
                date: toIsoDate(session.date),
                groupId: session.group?.id ?? 0,
                groupName: session.group?.name ?? 'Grupă necunoscută',
            })),
            byGroup: [...byGroup.values()].sort((a, b) => b.count - a.count),
        };
    }

    /**
     * Adds a period and cancels the classes it covers.
     *
     * **Cancels, never deletes.** A class that was on the timetable and did not happen is a fact
     * about the term; deleting the row would leave the history saying the week simply had one fewer
     * class in it. `CANCELLED` is also what the attendance screen and the unmarked-attendance report
     * already understand, so nothing downstream needs teaching.
     */
    async create(input: {
        name: string;
        startDate: string;
        endDate: string;
        locationId?: number | null;
        classesOptional?: boolean;
    }): Promise<{ period: NonTeachingPeriod; cancelled: number; optional: number }> {
        this.assertOrdered(input.startDate, input.endDate);

        if (input.locationId) {
            const location = await this.locationRepository.findOne({ where: { id: input.locationId } });
            if (!location) throw new NotFoundException('Location not found');
        }

        // Refused only over a period that says the same thing: same kind, same place. Christmas inside
        // a winter break with optional classes, and one address closed for a day inside a holiday of
        // the whole school, are both ordinary, and closed wins wherever the two meet: the generator
        // skips a closed day first and the vacation tick skips a cancelled class. Which of the two was
        // typed first makes no difference, so the rule stays symmetric.
        const qb = this.periodRepository
            .createQueryBuilder('period')
            .where('period.startDate <= :end', { end: input.endDate })
            .andWhere('period.endDate >= :start', { start: input.startDate })
            .andWhere('period.classesOptional = :classesOptional', { classesOptional: input.classesOptional ?? false });
        if (input.locationId) qb.andWhere('period.location = :locationId', { locationId: input.locationId });
        else qb.andWhere('period.location IS NULL');
        const overlapping = await qb.getOne();

        if (overlapping) {
            throw new ConflictException({
                message: `Intervalul se suprapune cu „${overlapping.name}" (${romanianDateRange(overlapping.startDate, overlapping.endDate)})`,
                error: 'PERIOD_OVERLAPS',
            });
        }

        return this.dataSource.transaction(async (manager) => {
            const period = await manager.save(NonTeachingPeriod, {
                name: input.name,
                startDate: input.startDate,
                endDate: input.endDate,
                location: input.locationId ? ({ id: input.locationId } as Location) : null,
                classesOptional: input.classesOptional ?? false,
            });

            if (period.classesOptional) {
                const optional = await this.tickOptional(manager, period, true);
                this.logger.log(`Added "${input.name}" (${input.startDate}–${input.endDate}) with optional classes; ${optional} class session(s) ticked.`);
                return { period, cancelled: 0, optional };
            }

            const impact = await this.impactOf(input);
            if (impact.affected.length > 0) {
                await manager
                    .createQueryBuilder()
                    .update(ClassSession)
                    .set({ status: ClassSessionStatus.CANCELLED, notes: cancelledBy(input.name) })
                    .whereInIds(impact.affected.map((session) => session.id))
                    .execute();
                // A child the office moved into one of these classes for the week is released, as a
                // class cancelled by hand releases them — the review of 25 September 2026. Before,
                // the placement kept pointing at a class that was off, so the child never came back
                // among the ones to place, and the office's count said there was nobody to move.
                // Nobody is written to, as before: a holiday is not news (S2), and the office's own
                // list is what the release reaches.
                for (const session of impact.affected) {
                    await this.replacements.clearOn(session.id, manager);
                }
            }

            this.logger.log(`Added "${input.name}" (${input.startDate}–${input.endDate}); cancelled ${impact.affected.length} class session(s).`);
            return { period, cancelled: impact.affected.length, optional: 0 };
        });
    }

    /**
     * Removes a period, and puts back the coming classes it cancelled.
     *
     * A holiday typed on the wrong week, or turned from closed into one with optional classes, left
     * its classes cancelled, to be put back one at a time. The ones it cancelled carry its own note
     * and nothing else, so a class called off because the teacher was ill is not mistaken for them.
     * What stays off: a class behind today, one another closed period still covers, one whose group
     * has changed its day meanwhile, and one whose room now holds another class at that hour. Nobody
     * is written to, as nobody was when the period was added.
     */
    async remove(id: number): Promise<{ message: string; restored: number }> {
        const period = await this.periodRepository.findOne({ where: { id }, relations: { location: true } });
        if (!period) throw new NotFoundException('Non-teaching period not found');

        if (!period.classesOptional) {
            const restored = await this.dataSource.transaction(async (manager) => {
                await manager.delete(NonTeachingPeriod, id);
                return this.restoreCancelledBy(manager, period);
            });
            return { message: 'Intervalul a fost șters.', restored };
        }

        // A holiday typed by mistake takes its ticks back with it, where nobody has marked anybody
        // yet: a class already taught keeps what the teacher saw on its register.
        await this.dataSource.transaction(async (manager) => {
            await manager.delete(NonTeachingPeriod, id);
            await this.tickOptional(manager, period, false);
        });
        return { message: 'Vacanța a fost ștearsă. Orele din ea sunt din nou ore obișnuite.', restored: 0 };
    }

    private async restoreCancelledBy(manager: EntityManager, period: NonTeachingPeriod): Promise<number> {
        const today = schoolDay(new Date());
        const start = period.startDate > today ? period.startDate : today;
        if (start > period.endDate) return 0;

        const qb = manager
            .createQueryBuilder(ClassSession, 'session')
            .innerJoinAndSelect('session.group', 'group')
            .innerJoinAndSelect('session.room', 'room')
            .innerJoinAndSelect('room.location', 'location')
            .andWhere('session.date BETWEEN :start AND :end', { start, end: period.endDate })
            .andWhere('session.status = :cancelled', { cancelled: ClassSessionStatus.CANCELLED })
            .andWhere('session.notes = :note', { note: cancelledBy(period.name) })
            .andWhere('group.isActive = true')
            // The group moved to another hour or room meanwhile, and its cancelled classes stayed where
            // they were: put back, one would stand at an hour nobody comes at.
            .andWhere('session.startTime = group.startTime AND session.endTime = group.endTime AND session.room = group.room')
            .andWhere('(session.scheduledFor IS NULL OR session.scheduledFor = session.date)')
            .andWhere(
                `NOT EXISTS (
                    SELECT 1 FROM class_sessions other
                    WHERE other.room_id = room.id AND other.date = session.date AND other.id <> session.id
                      AND other.status <> :cancelled AND other."startTime" < session."endTime" AND other."endTime" > session."startTime"
                )`,
            )
            .orderBy('session.date', 'ASC');
        if (period.location) qb.andWhere('location.id = :locationId', { locationId: period.location.id });
        const sessions = await qb.getMany();

        const from = parseIsoDate(start);
        const until = addDays(parseIsoDate(period.endDate), 1);
        let restored = 0;
        for (const locationId of new Set(sessions.map((session) => session.room.location.id))) {
            const closed = await this.namesByDate(false, from, until, locationId, manager);
            const optional = await this.optionalDatesIn(from, until, locationId, manager);
            for (const session of sessions.filter((row) => row.room.location.id === locationId)) {
                const day = toIsoDate(session.date);
                const stillClosedBy = closed.get(day);
                if (stillClosedBy) {
                    // The other period takes the class over, or removing it later would find nothing.
                    await manager.update(ClassSession, { id: session.id }, { notes: cancelledBy(stillClosedBy) });
                    continue;
                }
                await manager.update(
                    ClassSession,
                    { id: session.id, status: ClassSessionStatus.CANCELLED },
                    { status: ClassSessionStatus.SCHEDULED, notes: null, isVacation: optional.has(day) },
                );
                restored += 1;
            }
        }
        this.logger.log(`Removed "${period.name}" (${period.startDate}–${period.endDate}); ${restored} class session(s) put back.`);
        return restored;
    }

    /**
     * Whether a class carries the vacation tick once it is on `to`: the day it is held decides.
     *
     * The tick came only from the generator and from adding a holiday, so a class moved into an
     * optional week billed the whole group and one moved out of it billed only who came. A tick put by
     * hand on a class that stays outside every holiday, or on its own day, is kept.
     */
    async vacationTickOn(
        to: { date: Date; locationId: number | null },
        was: { date: Date; locationId: number | null; isVacation: boolean } | null,
    ): Promise<boolean> {
        const optionalOn = async (day: { date: Date; locationId: number | null }) => {
            // A `date` column comes back from the driver as text, whatever the entity declares.
            const iso = toIsoDate(day.date);
            const date = parseIsoDate(iso);
            return (await this.optionalDatesIn(date, addDays(date, 1), day.locationId)).has(iso);
        };
        const isOptional = await optionalOn(to);
        if (!was) return isOptional;
        const sameDay = toIsoDate(was.date) === toIsoDate(to.date);
        return vacationTick({ isVacation: was.isVacation, sameDay, isOptional, wasOptional: !sameDay && !isOptional && (await optionalOn(was)) });
    }

    /**
     * Puts the vacation tick on every class a holiday with optional classes covers, or takes it off.
     *
     * The same three lines `ClassSessionService.setVacation` draws: a cancelled class is not a
     * vacation one, a month already invoiced is not changed, and the month's lock is taken first,
     * so an issue in the same second either reads the ticks or makes this leave its month alone.
     */
    private async tickOptional(manager: EntityManager, period: NonTeachingPeriod, isVacation: boolean): Promise<number> {
        const qb = manager
            .createQueryBuilder(ClassSession, 'session')
            .leftJoinAndSelect('session.room', 'room')
            .leftJoinAndSelect('room.location', 'location')
            .andWhere('session.date BETWEEN :start AND :end', { start: period.startDate, end: period.endDate })
            .andWhere('session.status <> :cancelled', { cancelled: ClassSessionStatus.CANCELLED });
        if (period.location) {
            qb.andWhere('location.id = :locationId', { locationId: period.location.id });
        }
        if (!isVacation) {
            qb.andWhere('NOT EXISTS (SELECT 1 FROM attendances marked WHERE marked.class_session_id = session.id)');
        }
        let sessions = await qb.getMany();
        if (!isVacation && sessions.length > 0) {
            // A day another holiday with optional classes still covers keeps its tick.
            // Asked per address: a holiday of one address says nothing about the other's classes.
            const from = parseIsoDate(period.startDate);
            const until = addDays(parseIsoDate(period.endDate), 1);
            const locationOf = (session: ClassSession) => session.room.location.id;
            const still = new Map<number, Set<string>>();
            for (const id of new Set(sessions.map(locationOf))) still.set(id, await this.optionalDatesIn(from, until, id, manager));
            sessions = sessions.filter((session) => !still.get(locationOf(session))?.has(toIsoDate(session.date)));
        }

        const monthOf = new Map(sessions.map((session) => [session.id, teachingMonthOf(session.date)]));
        const months = [...new Set(monthOf.values())];
        if (months.length === 0) return 0;
        await lockInvoiceMonths(manager, months);
        const invoiced = await manager.find(Invoice, { where: { monthIssued: In(months) }, select: { id: true, monthIssued: true } });
        const closed = new Set(invoiced.map((invoice) => invoice.monthIssued));

        const ids = sessions.filter((session) => !closed.has(monthOf.get(session.id)!)).map((session) => session.id);
        if (ids.length === 0) return 0;
        await manager.update(ClassSession, { id: In(ids), status: Not(ClassSessionStatus.CANCELLED) }, { isVacation });
        return ids.length;
    }

    private assertOrdered(startDate: string, endDate: string): void {
        if (parseIsoDate(endDate) < parseIsoDate(startDate)) {
            throw new BadRequestException({
                message: 'Data de sfârșit este înaintea celei de început',
                error: 'PERIOD_ENDS_BEFORE_IT_STARTS',
            });
        }
    }
}
