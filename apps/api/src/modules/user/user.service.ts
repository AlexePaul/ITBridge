import { ConflictException, Injectable, NotFoundException } from '@nestjs/common';
import { InjectDataSource, InjectRepository } from '@nestjs/typeorm';
import * as bcrypt from 'bcrypt';
import { DataSource, EntityManager, IsNull, Repository } from 'typeorm';
import { Session } from 'src/entities/session.entity';
import { User } from 'src/entities/user.entity';
import { AuditAction } from 'src/enum/audit-action.enum';
import { Role } from 'src/enum/role.enum';
import type { Actor } from 'src/modules/audit/audit.service';
import { AuditService } from 'src/modules/audit/audit.service';
import { CreateTeacherDto } from './dto/createTeacher.dto';
import { UpdateAccountDto } from './dto/updateAccount.dto';

/**
 * The accounts, from the app. An admin opens as many teacher accounts as there are teachers; an admin
 * account itself is still made only by `pnpm admin:create`, and from here it can only be renamed, so no
 * press on this screen can lock the school out.
 *
 * Every change leaves its trail in its own transaction, field names only (E07/S3).
 */
@Injectable()
export class UserService {
    constructor(
        @InjectRepository(User) private readonly users: Repository<User>,
        @InjectDataSource() private readonly dataSource: DataSource,
        private readonly audit: AuditService,
    ) {}

    /** Everybody who can teach a group, which is every account: the admin teaches too. */
    async list(): Promise<User[]> {
        return this.users.find({ order: { id: 'ASC' } });
    }

    async createTeacher(dto: CreateTeacherDto, actor: Actor): Promise<User> {
        const passwordHash = await bcrypt.hash(dto.password, 10);
        const id = await this.dataSource.transaction(async (manager) => {
            await this.assertUsernameFree(dto.username, null, manager);
            const created = await manager.save(User, { username: dto.username, name: dto.name, passwordHash, role: Role.TEACHER });
            await this.audit.recordPersonalDataChange(
                { actor, action: AuditAction.CREATED, entityType: 'User', entityId: created.id, fields: ['user', 'role'], note: 'cont de profesor' },
                manager,
            );
            return created.id;
        });
        return this.users.findOneByOrFail({ id });
    }

    /** A new password closes every session of the account, like every other password change. */
    async update(id: number, dto: UpdateAccountDto, actor: Actor): Promise<User> {
        const passwordHash = dto.password === undefined ? undefined : await bcrypt.hash(dto.password, 10);
        await this.dataSource.transaction(async (manager) => {
            const user = await manager.findOne(User, { where: { id }, lock: { mode: 'pessimistic_write' } });
            if (!user) throw new NotFoundException('Account not found');
            if (passwordHash !== undefined && user.role !== Role.TEACHER) throw adminAccount();

            const fields: string[] = [];
            if (dto.name !== undefined && dto.name !== user.name) {
                await manager.update(User, { id }, { name: dto.name });
                fields.push('name');
            }
            if (dto.username !== undefined && dto.username !== user.username) {
                await this.assertUsernameFree(dto.username, id, manager);
                await manager.update(User, { id }, { username: dto.username });
                fields.push('username');
            }
            if (passwordHash !== undefined) {
                await manager.update(User, { id }, { passwordHash });
                await manager.update(Session, { user: { id }, revokedAt: IsNull() }, { revokedAt: new Date() });
                fields.push('password');
            }
            await this.audit.recordPersonalDataChange({ actor, action: AuditAction.UPDATED, entityType: 'User', entityId: id, fields }, manager);
        });
        return this.users.findOneByOrFail({ id });
    }

    /** Signing in ignores capitals, so „Ana" beside „ana" would be two accounts behind one name. */
    private async assertUsernameFree(username: string, ownId: number | null, manager: EntityManager): Promise<void> {
        const query = manager.createQueryBuilder(User, 'user').andWhere('lower(user.username) = lower(:username)', { username });
        if (ownId !== null) query.andWhere('user.id <> :ownId', { ownId });
        if (await query.getExists()) throw new ConflictException({ message: 'The username is taken', error: 'USERNAME_TAKEN' });
    }

    /** The sessions and the phones go with the account; the groups and classes stay, with nobody assigned. */
    async remove(id: number, actor: Actor): Promise<void> {
        await this.dataSource.transaction(async (manager) => {
            const user = await manager.findOne(User, { where: { id }, lock: { mode: 'pessimistic_write' } });
            if (!user) throw new NotFoundException('Account not found');
            if (user.role !== Role.TEACHER) throw adminAccount();
            await manager.delete(User, { id });
            await this.audit.recordPersonalDataChange(
                { actor, action: AuditAction.DELETED, entityType: 'User', entityId: id, fields: ['user', 'role'], note: 'cont de profesor' },
                manager,
            );
        });
    }
}

const adminAccount = () => new ConflictException({ message: 'An admin account can only be renamed here', error: 'ACCOUNT_IS_ADMIN' });
