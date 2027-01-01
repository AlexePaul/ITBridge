import { ConflictException, Injectable, NotFoundException } from '@nestjs/common';
import { InjectDataSource, InjectRepository } from '@nestjs/typeorm';
import { DataSource, Not, Repository } from 'typeorm';
import { ClassSession } from 'src/entities/class-session.entity';
import { Group } from 'src/entities/group.entity';
import { Location } from 'src/entities/location.entity';
import { Room } from 'src/entities/room.entity';
import { CreateRoomDto } from './dto/createRoom.dto';
import { FilterRoomDto } from './dto/filterRoom.dto';
import { UpdateRoomDto } from './dto/updateRoom.dto';
import { applyDefined } from 'src/common/apply-defined';
import { EnrollmentService } from 'src/modules/enrollment/enrollment.service';

@Injectable()
export class RoomService {
    constructor(
        @InjectRepository(Room) private readonly roomRepository: Repository<Room>,
        @InjectRepository(Location) private readonly locationRepository: Repository<Location>,
        @InjectRepository(Group) private readonly groupRepository: Repository<Group>,
        @InjectRepository(ClassSession) private readonly classSessionRepository: Repository<ClassSession>,
        @InjectDataSource() private readonly dataSource: DataSource,
        private readonly enrollments: EnrollmentService,
    ) {}

    async createRoom(dto: CreateRoomDto): Promise<Room> {
        const location = await this.findLocationOrFail(dto.locationId);
        await this.assertNameIsFree(dto.name, dto.locationId);

        const { locationId: _locationId, ...fields } = dto;
        const room = this.roomRepository.create(fields);
        room.location = location;
        return this.roomRepository.save(room);
    }

    /** The location always comes along: a room name means nothing without the address it is at. */
    async findRooms(filters: FilterRoomDto): Promise<Room[]> {
        return this.roomRepository.find({
            where: filters.locationId === undefined ? {} : { location: { id: filters.locationId } },
            relations: { location: true },
            order: { location: { name: 'ASC' }, name: 'ASC' },
        });
    }

    async findRoomById(id: number): Promise<Room> {
        const room = await this.roomRepository.findOne({ where: { id }, relations: { location: true } });
        if (!room) {
            throw new NotFoundException('Room not found');
        }
        return room;
    }

    async updateRoom(id: number, dto: UpdateRoomDto): Promise<Room> {
        const room = await this.findRoomById(id);

        // A room can be moved between locations, and the name only has to be unique within one —
        // so the check runs against wherever it is about to live, not where it lives now.
        const targetLocationId = dto.locationId ?? room.location.id;
        if (dto.locationId !== undefined && dto.locationId !== room.location.id) {
            room.location = await this.findLocationOrFail(dto.locationId);
        }
        if (dto.name !== undefined || dto.locationId !== undefined) {
            await this.assertNameIsFree(dto.name ?? room.name, targetLocationId, id);
        }

        const { locationId: _locationId, ...fields } = dto;
        const computersBefore = room.computers;
        applyDefined(room, fields);
        if (room.computers === computersBefore) return this.roomRepository.save(room);

        // The computers are the seats of every group here, so this is a change to each of them: the
        // groups are locked first, lowest id first, as every seat-touching transaction does, and a
        // seat gained is offered to whoever waits. Fewer computers than children is not refused — a
        // computer that broke is a fact — it leaves the group full until somebody moves.
        return this.dataSource.transaction(async (manager) => {
            const groups = await manager.getRepository(Group).find({ where: { room: { id } }, select: { id: true }, order: { id: 'ASC' } });
            for (const group of groups) await this.enrollments.lockGroup(manager, group.id);
            const saved = await manager.save(Room, room);
            await this.enrollments.offerFreeSeatsIn(
                groups.map((group) => group.id),
                manager,
            );
            return saved;
        });
    }

    async deleteRoom(id: number): Promise<void> {
        // Same reasoning as deleting a location: the FK is RESTRICT, and a driver error would
        // reach the client as an unexplained 500.
        const groups = await this.groupRepository.count({ where: { room: { id } } });
        if (groups > 0) {
            throw new ConflictException({ message: 'Room still hosts groups; move them to another room first', error: 'ROOM_HAS_GROUPS' });
        }
        // A class keeps the room it was held in, even after its group moves on — also RESTRICT, and
        // it reached the screen as the filter's English "still referenced" (QA of 26 September
        // 2026). A room with a history is closed with `isActive`, not deleted.
        const classes = await this.classSessionRepository.count({ where: { room: { id } } });
        if (classes > 0) {
            throw new ConflictException({ message: 'Classes were held or are planned in this room; deactivate it instead', error: 'ROOM_HAS_CLASSES' });
        }
        const result = await this.roomRepository.delete(id);
        if (result.affected === 0) {
            throw new NotFoundException('Room not found');
        }
    }

    private async findLocationOrFail(id: number): Promise<Location> {
        const location = await this.locationRepository.findOne({ where: { id } });
        if (!location) {
            throw new NotFoundException('Location not found');
        }
        return location;
    }

    private async assertNameIsFree(name: string, locationId: number, exceptId?: number): Promise<void> {
        const existing = await this.roomRepository.findOne({
            where: { name, location: { id: locationId }, ...(exceptId === undefined ? {} : { id: Not(exceptId) }) },
        });
        if (existing) {
            throw new ConflictException({ message: 'A room with this name already exists at this location', error: 'ROOM_NAME_TAKEN' });
        }
    }
}
