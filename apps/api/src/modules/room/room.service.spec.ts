import { Test, TestingModule } from '@nestjs/testing';
import { ConflictException, NotFoundException } from '@nestjs/common';
import { RoomService } from './room.service';
import { ClassSession } from 'src/entities/class-session.entity';
import { Group } from 'src/entities/group.entity';
import { Location } from 'src/entities/location.entity';
import { Room } from 'src/entities/room.entity';
import { EnrollmentService } from 'src/modules/enrollment/enrollment.service';
import {
    createMockEntityManager,
    createMockRepository,
    MockEntityManager,
    MockRepository,
    provideMockDataSource,
    provideMockRepository,
} from 'src/testing/repository.mock';

describe('RoomService', () => {
    let service: RoomService;
    let roomRepo: MockRepository;
    let locationRepo: MockRepository;
    let groupRepo: MockRepository;
    let classSessionRepo: MockRepository;
    let manager: MockEntityManager;
    let enrollments: { lockGroup: jest.Mock; offerFreeSeatsIn: jest.Mock };

    const location = { id: 1, name: 'Drumul Taberei', slug: 'drumul-taberei' };
    const dto = { name: 'Sala 1', locationId: 1, computers: 10 };

    beforeEach(async () => {
        roomRepo = createMockRepository();
        locationRepo = createMockRepository();
        groupRepo = createMockRepository();
        classSessionRepo = createMockRepository();
        manager = createMockEntityManager(new Map<unknown, MockRepository>([[Group, groupRepo]]));
        enrollments = { lockGroup: jest.fn().mockResolvedValue({}), offerFreeSeatsIn: jest.fn().mockResolvedValue(undefined) };
        const module: TestingModule = await Test.createTestingModule({
            providers: [
                RoomService,
                provideMockRepository(Room, roomRepo),
                provideMockRepository(Location, locationRepo),
                provideMockRepository(Group, groupRepo),
                provideMockRepository(ClassSession, classSessionRepo),
                provideMockDataSource(manager),
                { provide: EnrollmentService, useValue: enrollments },
            ],
        }).compile();
        service = module.get(RoomService);

        locationRepo.findOne!.mockResolvedValue(location);
        roomRepo.findOne!.mockResolvedValue(null);
        roomRepo.create!.mockImplementation((d: unknown) => ({ ...(d as object) }));
        roomRepo.save!.mockImplementation((r: unknown) => Promise.resolve(r));
        groupRepo.count!.mockResolvedValue(0);
        classSessionRepo.count!.mockResolvedValue(0);
    });

    it('attaches the room to its location, without leaving a stray locationId behind', async () => {
        const created = await service.createRoom(dto);

        expect(created.location).toBe(location);
        expect(created).not.toHaveProperty('locationId');
    });

    it('rejects a location that does not exist', async () => {
        locationRepo.findOne!.mockResolvedValue(null);
        await expect(service.createRoom(dto)).rejects.toThrow(NotFoundException);
        expect(roomRepo.save).not.toHaveBeenCalled();
    });

    it('rejects a duplicate room name within the same location', async () => {
        roomRepo.findOne!.mockResolvedValue({ id: 5, name: 'Sala 1' });
        await expect(service.createRoom(dto)).rejects.toThrow(ConflictException);
    });

    // "Sala 1" exists at both addresses in reality, so the name is only unique within a location.
    it('scopes the name check to the location', async () => {
        await service.createRoom(dto);

        expect(roomRepo.findOne).toHaveBeenCalledWith({ where: { name: 'Sala 1', location: { id: 1 } } });
    });

    it('lists every room when no location is given', async () => {
        roomRepo.find!.mockResolvedValue([]);
        await service.findRooms({});
        expect(roomRepo.find).toHaveBeenCalledWith(expect.objectContaining({ where: {} }));
    });

    it('filters by location when one is given', async () => {
        roomRepo.find!.mockResolvedValue([]);
        await service.findRooms({ locationId: 2 });
        expect(roomRepo.find).toHaveBeenCalledWith(expect.objectContaining({ where: { location: { id: 2 } } }));
    });

    it('checks the name against the location a room is moving to, not the one it is leaving', async () => {
        roomRepo.findOne!.mockResolvedValueOnce({ id: 1, name: 'Sala 1', computers: 10, location });
        locationRepo.findOne!.mockResolvedValue({ id: 2, name: 'Străulești', slug: 'straulesti' });
        roomRepo.findOne!.mockResolvedValueOnce(null);

        await service.updateRoom(1, { locationId: 2 });

        expect(roomRepo.findOne).toHaveBeenLastCalledWith(expect.objectContaining({ where: expect.objectContaining({ location: { id: 2 } }) }));
    });

    /** The computers are the seats of every group in the room, so a new number is theirs at once. */
    it('offers the seats new computers add, in every group of the room, behind their locks', async () => {
        roomRepo.findOne!.mockResolvedValue({ id: 1, name: 'Sala 1', computers: 8, location });
        groupRepo.find!.mockResolvedValue([{ id: 4 }, { id: 7 }]);

        await service.updateRoom(1, { computers: 10 });

        expect(enrollments.lockGroup.mock.calls).toEqual([
            [manager, 4],
            [manager, 7],
        ]);
        expect(manager.save).toHaveBeenCalledWith(Room, expect.objectContaining({ computers: 10 }));
        expect(enrollments.offerFreeSeatsIn).toHaveBeenCalledWith([4, 7], manager);
    });

    it('takes no group lock for an edit that leaves the computers alone', async () => {
        roomRepo.findOne!.mockResolvedValueOnce({ id: 1, name: 'Sala 1', computers: 10, location });

        await service.updateRoom(1, { name: 'Sala mare', computers: 10 });

        expect(enrollments.lockGroup).not.toHaveBeenCalled();
        expect(roomRepo.save).toHaveBeenCalledWith(expect.objectContaining({ name: 'Sala mare' }));
    });

    it('refuses to delete a room that still hosts groups', async () => {
        groupRepo.count!.mockResolvedValue(1);
        await expect(service.deleteRoom(1)).rejects.toThrow(ConflictException);
        expect(roomRepo.delete).not.toHaveBeenCalled();
    });

    it('refuses to delete a room that classes were held in, by name', async () => {
        classSessionRepo.count!.mockResolvedValue(3);
        await expect(service.deleteRoom(1)).rejects.toMatchObject({ response: { error: 'ROOM_HAS_CLASSES' } });
        expect(roomRepo.delete).not.toHaveBeenCalled();
    });

    it('rejects deleting a room that does not exist', async () => {
        roomRepo.delete!.mockResolvedValue({ affected: 0 });
        await expect(service.deleteRoom(99)).rejects.toThrow(NotFoundException);
    });
});
