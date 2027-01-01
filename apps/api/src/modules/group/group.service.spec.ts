import { Test, TestingModule } from '@nestjs/testing';
import { LessThan, MoreThan } from 'typeorm';
import { ConflictException, NotFoundException } from '@nestjs/common';
import { GroupService } from './group.service';
import { Group } from 'src/entities/group.entity';
import { User } from 'src/entities/user.entity';
import { Room } from 'src/entities/room.entity';
import {
    createMockEntityManager,
    createMockQueryBuilder,
    createMockRepository,
    MockEntityManager,
    MockRepository,
    provideMockDataSource,
    provideMockRepository,
} from 'src/testing/repository.mock';
import { EnrollmentService } from 'src/modules/enrollment/enrollment.service';
import { ClassSessionService } from 'src/modules/class-session/class-session.service';
import { Enrollment } from 'src/entities/enrollment.entity';
import { Attendance } from 'src/entities/attendance.entity';
import { WaitlistEntry } from 'src/entities/waitlist-entry.entity';
import { Announcement } from 'src/entities/announcement.entity';

describe('GroupService', () => {
    let service: GroupService;
    let groupRepo: MockRepository;
    let roomRepo: MockRepository;
    let manager: MockEntityManager;
    let enrollments: { lockGroup: jest.Mock; offerFreeSeatsIn: jest.Mock };
    let classSessions: { assertRoomHoldsGroup: jest.Mock; followGroup: jest.Mock; writeAhead: jest.Mock };

    /**
     * The group an edit starts from. `findOne` answers two questions in this service — "load the
     * group" and, with a weekday in the where, "is the slot taken" — so only the first gets a row.
     */
    const editing = (group: Record<string, unknown>) =>
        groupRepo.findOne!.mockImplementation(({ where }: { where: Record<string, unknown> }) =>
            // Every stored group has an end time; the fixtures below name it only when it matters.
            Promise.resolve(where.weekday === undefined && where.id === group.id ? { endTime: '18:30:00', ...group } : null),
        );

    const room = { id: 1, name: 'Sala 1', computers: 10, isActive: true, location: { id: 1, name: 'Drumul Taberei', isActive: true } };
    const dto = { name: 'Scratch Începători', weekday: 2 as const, startTime: '17:00', endTime: '18:30', roomId: 1, minAge: 7, maxAge: 10 };

    beforeEach(async () => {
        groupRepo = createMockRepository();
        roomRepo = createMockRepository();
        manager = createMockEntityManager();
        enrollments = { lockGroup: jest.fn().mockResolvedValue({}), offerFreeSeatsIn: jest.fn().mockResolvedValue(undefined) };
        classSessions = {
            assertRoomHoldsGroup: jest.fn().mockResolvedValue(undefined),
            followGroup: jest.fn().mockResolvedValue({ moved: 0, kept: 0, created: 0 }),
            writeAhead: jest.fn().mockResolvedValue([]),
        };
        const module: TestingModule = await Test.createTestingModule({
            providers: [
                GroupService,
                provideMockRepository(Group, groupRepo),
                provideMockRepository(Room, roomRepo),
                provideMockRepository(User, createMockRepository()),
                provideMockDataSource(manager),
                { provide: EnrollmentService, useValue: enrollments },
                { provide: ClassSessionService, useValue: classSessions },
            ],
        }).compile();
        service = module.get(GroupService);

        roomRepo.findOne!.mockResolvedValue(room);
        groupRepo.findOne!.mockResolvedValue(null);
        groupRepo.create!.mockImplementation((d: unknown) => ({ ...(d as object) }));
        groupRepo.save!.mockImplementation((g: unknown) => Promise.resolve(g));
        // What an edit hands back: the group read again, members and all.
        groupRepo.createQueryBuilder!.mockReturnValue(createMockQueryBuilder({ one: { id: 1 } }));
    });

    it('creates the group as active by default, in the room it was given', async () => {
        const created = await service.createGroup(dto);

        expect(created.isActive).toBe(true);
        expect(created.room).toBe(room);
        // The foreign key travels on the relation, not as a stray column of its own.
        expect(created).not.toHaveProperty('roomId');
    });

    it('writes the coming classes with the group, in one transaction', async () => {
        const created = await service.createGroup(dto);

        expect(classSessions.writeAhead).toHaveBeenCalledWith(created, manager);
    });

    it('writes the coming classes of a group made active again, and only then', async () => {
        editing({ id: 1, weekday: 2, startTime: '17:00:00', endTime: '18:30:00', room, isActive: false });
        await service.updateGroup(1, { name: 'Scratch' });
        expect(classSessions.writeAhead).not.toHaveBeenCalled();

        await service.updateGroup(1, { isActive: true });
        expect(classSessions.writeAhead).toHaveBeenCalledTimes(1);

        editing({ id: 1, weekday: 2, startTime: '17:00:00', endTime: '18:30:00', room, isActive: true });
        await service.updateGroup(1, { isActive: true });
        expect(classSessions.writeAhead).toHaveBeenCalledTimes(1);
    });

    it('rejects a room that does not exist', async () => {
        roomRepo.findOne!.mockResolvedValue(null);
        await expect(service.createGroup(dto)).rejects.toThrow(NotFoundException);
        expect(groupRepo.save).not.toHaveBeenCalled();
    });

    it('rejects a second group in the same room at the same time', async () => {
        groupRepo.findOne!.mockResolvedValue({ id: 9, name: 'Python Începători', room });

        await expect(service.createGroup(dto)).rejects.toThrow(ConflictException);
        expect(groupRepo.save).not.toHaveBeenCalled();
    });

    // The point of E08/S2. The old constraint was on weekday plus start time alone, so this was
    // rejected school-wide — which is impossible for a school teaching at two addresses.
    it('allows the same weekday and time in a different room', async () => {
        const otherRoom = { id: 2, name: 'Sala 1', computers: 10, isActive: true, location: { id: 2, name: 'Străulești', isActive: true } };
        roomRepo.findOne!.mockResolvedValue(otherRoom);

        const created = await service.createGroup({ ...dto, roomId: 2, name: 'Roblox Începători' });

        expect(created.room).toBe(otherRoom);
        // The collision check has to be asked about *that* room, or it answers a different question.
        expect(groupRepo.findOne).toHaveBeenCalledWith(expect.objectContaining({ where: expect.objectContaining({ room: { id: 2 } }) }));
    });

    it('refuses to schedule a group into a closed room', async () => {
        roomRepo.findOne!.mockResolvedValue({ ...room, isActive: false });
        await expect(service.createGroup(dto)).rejects.toThrow(ConflictException);
        expect(groupRepo.save).not.toHaveBeenCalled();
    });

    it('refuses to schedule a group at a closed location, even in an open room', async () => {
        roomRepo.findOne!.mockResolvedValue({ ...room, location: { ...room.location, isActive: false } });
        await expect(service.createGroup(dto)).rejects.toThrow(ConflictException);
    });

    it('compares start times in the stored form, so HH:MM and HH:MM:SS collide', async () => {
        await service.createGroup(dto);

        // Overlapping hours, in the stored form: it starts before this one ends and ends after it starts.
        expect(groupRepo.findOne).toHaveBeenCalledWith(
            expect.objectContaining({ where: expect.objectContaining({ startTime: LessThan('18:30:00'), endTime: MoreThan('17:00:00') }) }),
        );
    });

    it('getGroupById also loads the group members, the room and its location', async () => {
        const qb = createMockQueryBuilder({ one: { id: 1 } });
        groupRepo.createQueryBuilder!.mockReturnValue(qb);

        await service.getGroupById(1);

        expect(qb.leftJoinAndSelect).toHaveBeenCalledWith('group.children', 'children');
        expect(qb.leftJoinAndSelect).toHaveBeenCalledWith('group.room', 'room');
        expect(qb.leftJoinAndSelect).toHaveBeenCalledWith('room.location', 'location');
    });

    it('getGroups brings the room and location along, so a list can be filtered by location', async () => {
        groupRepo.find!.mockResolvedValue([]);

        await service.getGroups();

        expect(groupRepo.find).toHaveBeenCalledWith(expect.objectContaining({ relations: { room: { location: true }, teacher: true } }));
    });

    it('getGroupById rejects a group that does not exist', async () => {
        groupRepo.createQueryBuilder!.mockReturnValue(createMockQueryBuilder({ one: null }));
        await expect(service.getGroupById(99)).rejects.toThrow(NotFoundException);
    });

    it('updateGroup rejects a non-existent group before saving', async () => {
        await expect(service.updateGroup(99, { weekday: 2 })).rejects.toThrow(NotFoundException);
        expect(manager.save).not.toHaveBeenCalled();
    });

    it('updateGroup leaves the slot check alone when nothing about the slot changed', async () => {
        editing({ id: 1, weekday: 2, startTime: '17:00:00', room });

        await service.updateGroup(1, { name: 'Scratch Avansați' });

        expect(groupRepo.findOne).not.toHaveBeenCalledWith(expect.objectContaining({ where: expect.objectContaining({ weekday: expect.anything() }) }));
    });

    it('updateGroup checks the slot it is moving into, not the one it is leaving', async () => {
        editing({ id: 1, weekday: 2, startTime: '17:00:00', room });

        await service.updateGroup(1, { weekday: 3 });

        expect(groupRepo.findOne).toHaveBeenCalledWith(expect.objectContaining({ where: expect.objectContaining({ weekday: 3 }) }));
    });

    /**
     * `save` on a group loaded with its members rewrites `children.group_id` to match the list —
     * so an enrolment committed between the read and the write came out with no group. The
     * members are not loaded for an edit, and not handed to `save`.
     */
    it('updateGroup neither loads the members nor saves them', async () => {
        editing({ id: 1, weekday: 2, startTime: '17:00:00', room });

        await service.updateGroup(1, { name: 'Scratch Avansați' });

        expect(groupRepo.findOne).toHaveBeenCalledWith({ where: { id: 1 }, relations: { room: { location: true } } });
        const [, saved] = manager.save.mock.calls[0] as [unknown, Record<string, unknown>];
        expect(saved).not.toHaveProperty('children');
    });

    /**
     * A group moved to another day takes its coming classes with it, in the edit's transaction.
     * Before, the old day's classes stayed and the next generation wrote the new day's beside them.
     */
    it('updateGroup takes the coming classes along when the day, hour or room moves', async () => {
        editing({ id: 1, weekday: 2, startTime: '17:00:00', endTime: '18:30:00', room });

        await service.updateGroup(1, { weekday: 4 });

        expect(classSessions.followGroup).toHaveBeenCalledWith(
            expect.objectContaining({ id: 1, weekday: 4 }),
            { weekday: 2, startTime: '17:00:00', endTime: '18:30:00', room },
            manager,
        );
    });

    it('updateGroup leaves the classes alone when the slot did not move', async () => {
        editing({ id: 1, weekday: 2, startTime: '17:00:00', endTime: '18:30:00', room });

        await service.updateGroup(1, { name: 'Scratch Avansați', startTime: '17:00', endTime: '18:30' });

        expect(classSessions.followGroup).not.toHaveBeenCalled();
    });

    /** A bigger room, or a group made active again, is seats a waiting family can have, asked in the same transaction. */
    it('updateGroup hands whatever seats it freed to the waiting list', async () => {
        editing({ id: 1, weekday: 2, startTime: '17:00:00', room });

        await service.updateGroup(1, { isActive: true });

        expect(enrollments.offerFreeSeatsIn).toHaveBeenCalledWith([1], manager);
    });

    /** A group brings its children along, so a room with fewer computers has to seat them; a bigger one needs no asking. */
    it('asks whether a smaller room holds the group, and only then', async () => {
        editing({ id: 1, weekday: 2, startTime: '17:00:00', room });
        const smaller = { ...room, id: 2, computers: 6 };
        roomRepo.findOne!.mockResolvedValue(smaller);
        await service.updateGroup(1, { roomId: 2 });
        expect(enrollments.lockGroup).toHaveBeenCalledWith(manager, 1);
        expect(classSessions.assertRoomHoldsGroup).toHaveBeenCalledWith(1, smaller, manager);

        classSessions.assertRoomHoldsGroup.mockClear();
        editing({ id: 1, weekday: 2, startTime: '17:00:00', room });
        roomRepo.findOne!.mockResolvedValue({ ...room, id: 3, computers: 12 });
        await service.updateGroup(1, { roomId: 3 });
        expect(classSessions.assertRoomHoldsGroup).not.toHaveBeenCalled();
    });

    // A room closed after the fact must not freeze the groups already in it: renaming one, or
    // moving it out, is exactly what an admin does next.
    it('still allows editing a group that sits in a room which has since closed', async () => {
        const closed = { ...room, isActive: false };
        editing({ id: 1, weekday: 2, startTime: '17:00:00', room: closed });

        await expect(service.updateGroup(1, { name: 'Scratch Avansați' })).resolves.toBeDefined();
    });

    it('refuses to move a group into a closed room', async () => {
        editing({ id: 1, weekday: 2, startTime: '17:00:00', room });
        roomRepo.findOne!.mockResolvedValue({ id: 2, name: 'Sala 2', computers: 10, isActive: false, location: room.location });

        await expect(service.updateGroup(1, { roomId: 2 })).rejects.toThrow(ConflictException);
        expect(manager.save).not.toHaveBeenCalled();
    });

    describe('deleteGroup', () => {
        /** What each table answers to "how many rows point at this group". */
        const pointing = (counts: { enrolments?: number; marks?: number; waiting?: number; announcements?: number }) => {
            const answers = new Map<unknown, number>([
                [Enrollment, counts.enrolments ?? 0],
                [Attendance, counts.marks ?? 0],
                [WaitlistEntry, counts.waiting ?? 0],
                [Announcement, counts.announcements ?? 0],
            ]);
            manager.getRepository.mockImplementation((entity: unknown) => ({ count: jest.fn().mockResolvedValue(answers.get(entity) ?? 0) }));
        };

        it('rejects a group that does not exist', async () => {
            pointing({});
            manager.delete.mockResolvedValue({ affected: 0 });
            await expect(service.deleteGroup(99)).rejects.toThrow(NotFoundException);
        });

        it('deletes a group nothing points at', async () => {
            pointing({});
            await expect(service.deleteGroup(1)).resolves.toBeUndefined();
            expect(manager.delete).toHaveBeenCalledWith(Group, 1);
        });

        // QA of 26 September 2026: the first two reached the client as the generic "still
        // referenced", and the third went with the group in silence.
        it.each([
            [{ enrolments: 1 }, 'GROUP_HAS_ENROLMENTS'],
            [{ marks: 3 }, 'GROUP_HAS_ATTENDANCE'],
            [{ waiting: 2 }, 'GROUP_HAS_WAITLIST'],
            [{ announcements: 1 }, 'GROUP_HAS_ANNOUNCEMENTS'],
        ])('refuses a group with %o, by name', async (counts, code) => {
            pointing(counts);
            await expect(service.deleteGroup(1)).rejects.toMatchObject({ response: { error: code } });
            expect(manager.delete).not.toHaveBeenCalled();
        });
    });
});
