import { BadRequestException, ConflictException, Injectable, Logger, NotFoundException } from '@nestjs/common';
import { InjectRepository } from '@nestjs/typeorm';
import { Repository } from 'typeorm';
import { AbsenceNotice } from 'src/entities/absence-notice.entity';
import { Attendance } from 'src/entities/attendance.entity';
import { Child } from 'src/entities/child.entity';
import { ClassSession } from 'src/entities/class-session.entity';
import { Group } from 'src/entities/group.entity';
import { User } from 'src/entities/user.entity';
import { ClassSessionStatus } from 'src/enum/class-session-status.enum';
import { isInTime } from './absence-notice.rules';
import { AnnounceAbsenceDto } from './dto/announceAbsence.dto';

/**
 * A notice as it leaves this service — the entity, minus the rows loaded only to check it.
 *
 * `forResponse` used to return `AbsenceNotice` and cast the two trimmed objects back to `Child` and
 * `Group`, which said the opposite of what the method is for: the whole point is that `child.parent`
 * and `classSession.group.children` are *gone*. Written with `Omit` rather than by hand so a column
 * added to either entity reaches the screen without anybody remembering this file.
 *
 * Narrower than the wire contract, not wider: `packages/types/src/attendance.ts` declares `child` as
 * `{ id, firstName, lastName }`, so nothing changes shape on the way out — this only stops the
 * compiler from being told two things that are not true.
 */
export type AbsenceNoticeResponse = Omit<AbsenceNotice, 'child' | 'classSession'> & {
    child: Omit<Child, 'parent'>;
    classSession: Omit<ClassSession, 'group'> & { group: Omit<Group, 'children'> };
};

/**
 * Absences announced ahead of the class — E12/S3.
 *
 * The story's whole value is in the word *ahead*: the teacher learns before the lesson rather than
 * by counting empty chairs, and a family that took the trouble to say so is treated differently
 * from one that did not. Whether that difference becomes a make-up right is S4; this service
 * records the fact and freezes whether it arrived in time.
 */
@Injectable()
export class AbsenceNoticeService {
    private readonly logger = new Logger('AbsenceNotice');

    constructor(
        @InjectRepository(AbsenceNotice) private readonly noticeRepository: Repository<AbsenceNotice>,
        @InjectRepository(ClassSession) private readonly classSessionRepository: Repository<ClassSession>,
        @InjectRepository(Child) private readonly childRepository: Repository<Child>,
        @InjectRepository(Attendance) private readonly attendanceRepository: Repository<Attendance>,
    ) {}

    /**
     * Announces, or amends an announcement already made.
     *
     * Amending rather than refusing a second notice: a parent who writes again has changed their
     * mind or their wording, not produced a second absence. `inTime` is recomputed on an amendment,
     * because the amendment is itself an act with a moment — and the moment is judged against one
     * deadline for the whole week, Monday noon (`isInTime`), never against the hour the class
     * starts. So a family that announces on Sunday and corrects the reason on Monday at eleven is
     * still in time, while one that first says anything on Monday afternoon is not, however early
     * they meant to. It cuts the other way too, and that is what "recomputed" costs: an amendment
     * made after Monday noon spends the standing the first notice had.
     */
    async announce(dto: AnnounceAbsenceDto, userId: number, now: Date = new Date()): Promise<AbsenceNoticeResponse> {
        const child = await this.childRepository.findOne({
            where: { id: dto.childId },
        });
        if (!child) throw new NotFoundException('Child not found');

        // The row-level rule of the whole codebase, in its narrowest form: a parent may speak for
        // their own children and for nobody else's. `?.` because a profile an admin typed in from a
        // phone call has no account behind it.
        //

        const session = await this.classSessionRepository.findOne({
            where: { id: dto.classSessionId },
            relations: { group: { children: true } },
        });
        if (!session) throw new NotFoundException('Class session not found');

        // Announcing an absence from a class the child does not attend is a mistyped id, not a
        // statement about anything. Checked against the group rather than against `Child.group`,
        // which is the derived column.
        if (!session.group.children.some((groupChild) => groupChild.id === child.id)) {
            throw new BadRequestException({
                message: 'Copilul nu e în grupa care ține ședința asta.',
                error: 'CHILD_NOT_IN_SESSION_GROUP',
            });
        }

        if (session.status === ClassSessionStatus.CANCELLED) {
            throw new ConflictException({
                message: 'Ședința e anulată — nu are cine să lipsească de la ea.',
                error: 'CLASS_SESSION_CANCELLED',
            });
        }

        // Once the register is taken, what happened is known, and a notice would be a claim about a
        // class whose truth is already written down.
        const marked = await this.attendanceRepository.findOne({
            where: { classSession: { id: session.id }, child: { id: child.id } },
        });
        if (marked) {
            throw new ConflictException({
                message: 'Prezența la ședința asta a fost deja marcată.',
                error: 'ATTENDANCE_ALREADY_MARKED',
            });
        }

        const existing = await this.noticeRepository.findOne({
            where: { child: { id: child.id }, classSession: { id: session.id } },
        });

        const notice = existing ?? new AbsenceNotice();
        notice.child = child;
        notice.classSession = session;
        notice.reason = dto.reason;
        notice.inTime = isInTime(session, now);
        notice.announcedBy = { id: userId } as User;

        const saved = await this.noticeRepository.save(notice);
        this.logger.log(`Absence announced for child ${child.id} at session ${session.id}; in time: ${saved.inTime}.`);
        return this.forResponse(saved);
    }

    /** The saved notice, minus the group's whole roster, loaded only to check that the child is in it. */
    private forResponse(notice: AbsenceNotice): AbsenceNoticeResponse {
        const { children: _children, ...group } = notice.classSession.group;
        return { ...notice, classSession: { ...notice.classSession, group } };
    }

    /** Withdraws a notice — the child is coming after all. */
    async withdraw(id: number): Promise<{ message: string }> {
        const notice = await this.noticeRepository.findOne({
            where: { id },
        });
        if (!notice) throw new NotFoundException('Absence notice not found');

        await this.noticeRepository.delete(id);
        return { message: 'Anunțul a fost retras.' };
    }

    /**
     * The notices for one class, keyed by child — what the register needs to show them.
     *
     * A `Map` because the only caller asks "does this child have one?" once per row.
     */
    async forSession(classSessionId: number): Promise<Map<number, AbsenceNotice>> {
        const notices = await this.noticeRepository.find({
            where: { classSession: { id: classSessionId } },
            relations: { child: true },
        });
        return new Map(notices.map((notice) => [notice.child.id, notice]));
    }

    /**
     * The children the office moved into this class for the week — E12/S4, read from the host's
     * side. With each child's own group, so the register can say where they came from.
     */
    async placedIn(classSessionId: number): Promise<AbsenceNotice[]> {
        return this.noticeRepository.find({
            where: { replacementSession: { id: classSessionId } },
            relations: { child: { parent: true, group: true } },
        });
    }

    /**
     * Everything still ahead, soonest first: a notice whose class is on or after `from`, **or whose
     * move is** — the review of 25 September 2026.
     *
     * Past notices are left out on purpose: this list answers "who is missing this week", and a notice from October is history,
     * which the register already holds. But a move is not past while the class it moved the child
     * to is ahead: keyed on the missed class alone, the portal dropped Monday's move to Saturday the
     * day after Monday, and the family read "nicio mutare" about the one thing they still had to do.
     * Compared as days (`YYYY-MM-DD`): a class later today is still ahead.
     */
    async upcoming(from: string): Promise<AbsenceNotice[]> {
        const qb = this.noticeRepository
            .createQueryBuilder('notice')
            .leftJoinAndSelect('notice.child', 'child')
            .leftJoinAndSelect('notice.classSession', 'session')
            .leftJoinAndSelect('session.group', 'group')
            // The move, with everything the family needs to act on it — E12/S4. The group is the
            // name they look for, the room and its location are where they drive to. Without this
            // join the portal would read every notice as "not yet placed", which is the one wrong
            // answer this list exists to avoid.
            .leftJoinAndSelect('notice.replacementSession', 'replacement')
            .leftJoinAndSelect('replacement.group', 'replacementGroup')
            .leftJoinAndSelect('replacement.room', 'replacementRoom')
            .leftJoinAndSelect('replacementRoom.location', 'replacementLocation')
            .andWhere('(session.date >= :from OR replacement.date >= :from)', { from })
            .orderBy('session.date', 'ASC')
            .addOrderBy('session.startTime', 'ASC');

        return qb.getMany();
    }
}
