import { Test, TestingModule } from '@nestjs/testing';
import { UnauthorizedException } from '@nestjs/common';
import { JwtModule, JwtService } from '@nestjs/jwt';
import * as bcrypt from 'bcrypt';
import { AuthService } from './auth.service';
import { User } from 'src/entities/user.entity';
import { jwtConstants } from 'src/constants/jwtConstants';
import { createMockRepository, MockRepository, provideMockRepository } from 'src/testing/repository.mock';
import { SessionService } from './session.service';
import { LoginBlockService } from './login-block.service';

describe('AuthService', () => {
    let service: AuthService;
    let jwtService: JwtService;
    let userRepo: MockRepository;
    let sessions: Record<string, jest.Mock>;

    /** The last builder `userRepo.createQueryBuilder` handed out, for asserting what it selected. */
    let userQueryBuilder: Record<string, jest.Mock> = {};

    beforeEach(async () => {
        userRepo = createMockRepository();

        // `login` looks the user up case-insensitively, which needs a query builder
        // rather than `findOne`. The builder's `getOne` delegates to the same `findOne` mock, so
        // every test below still says "the repository holds this user" in one place, and the
        // recorded `where` clause stays assertable.
        userRepo.createQueryBuilder!.mockImplementation(() => {
            const qb: Record<string, jest.Mock> = {};
            // `passwordHash` is `select: false`, so `login` has to ask for it by name.
            qb.addSelect = jest.fn().mockReturnValue(qb);
            qb.where = jest.fn().mockReturnValue(qb);
            qb.andWhere = jest.fn().mockReturnValue(qb);
            qb.getOne = jest.fn(() => userRepo.findOne!() as Promise<unknown>);
            userQueryBuilder = qb;
            return qb;
        });

        sessions = {
            startSession: jest.fn(),
            rotate: jest.fn(),
            revoke: jest.fn(),
            revokeAllForUser: jest.fn(),
            revokeOne: jest.fn().mockResolvedValue(true),
            listActive: jest.fn().mockResolvedValue([]),
        };

        // A real JwtService, not a mock: issued tokens must be verifiable, and the expiry test
        // would be meaningless against a mock.
        const module: TestingModule = await Test.createTestingModule({
            imports: [JwtModule.register({})],
            providers: [AuthService, provideMockRepository(User, userRepo), { provide: SessionService, useValue: sessions }, LoginBlockService],
        }).compile();

        service = module.get(AuthService);
        jwtService = module.get(JwtService);
    });

    describe('login', () => {
        const withUser = async (password: string) => {
            const passwordHash = await bcrypt.hash(password, 10);
            userRepo.findOne!.mockResolvedValue({ id: 3, username: 'ana', passwordHash, role: 'ADMIN' });
        };

        it('asks for the hash by name — the column is select: false and this is its one reader', async () => {
            await withUser('parola123');

            await service.login({ username: 'ana', password: 'parola123' });

            expect(userQueryBuilder.addSelect).toHaveBeenCalledWith('user.passwordHash');
        });

        it('accepts the correct password', async () => {
            await withUser('corecta');
            await expect(service.login({ username: 'ana', password: 'corecta' })).resolves.toMatchObject({
                message: 'Login successful',
            });
        });

        it('rejects a wrong password', async () => {
            await withUser('corecta');
            await expect(service.login({ username: 'ana', password: 'gresita' })).rejects.toThrow(UnauthorizedException);
        });

        it('rejects a user that does not exist', async () => {
            userRepo.findOne!.mockResolvedValue(null);
            await expect(service.login({ username: 'nimeni', password: 'x' })).rejects.toThrow(UnauthorizedException);
        });

        it('does not distinguish an unknown user from a wrong password', async () => {
            // Different messages would allow account enumeration.
            userRepo.findOne!.mockResolvedValue(null);
            const absent = await service.login({ username: 'nimeni', password: 'x' }).catch((e: Error) => e.message);

            await withUser('corecta');
            const wrong = await service.login({ username: 'ana', password: 'gresita' }).catch((e: Error) => e.message);

            expect(absent).toBe(wrong);
        });
    });

    describe('refreshToken', () => {
        it('issues a fresh access token carrying the current role from the database', async () => {
            const refreshToken = jwtService.sign({ sub: 3 }, { secret: jwtConstants.refreshTokenSecret });
            userRepo.findOne!.mockResolvedValue({ id: 3, username: 'ana', role: 'ADMIN' });

            const { accessToken } = await service.refreshToken({ refreshToken });

            expect(jwtService.verify(accessToken, { secret: jwtConstants.accessTokenSecret })).toMatchObject({
                sub: 3,
                role: 'ADMIN',
            });
        });

        it('rejects a token signed with a different secret', async () => {
            const foreign = jwtService.sign({ sub: 3 }, { secret: 'alt-secret' });
            await expect(service.refreshToken({ refreshToken: foreign })).rejects.toThrow(UnauthorizedException);
        });

        it('rejects an access token used as a refresh token', async () => {
            const access = jwtService.sign({ sub: 3, role: 'ADMIN' }, { secret: jwtConstants.accessTokenSecret });
            await expect(service.refreshToken({ refreshToken: access })).rejects.toThrow(UnauthorizedException);
        });

        it('rejects an expired token', async () => {
            const expired = jwtService.sign({ sub: 3 }, { secret: jwtConstants.refreshTokenSecret, expiresIn: '-1s' });
            await expect(service.refreshToken({ refreshToken: expired })).rejects.toThrow(UnauthorizedException);
        });

        it('rejects a valid token whose user has been deleted', async () => {
            const refreshToken = jwtService.sign({ sub: 3 }, { secret: jwtConstants.refreshTokenSecret });
            userRepo.findOne!.mockResolvedValue(null);

            await expect(service.refreshToken({ refreshToken })).rejects.toThrow(UnauthorizedException);
        });

        it('rejects garbage', async () => {
            await expect(service.refreshToken({ refreshToken: 'nu-e-un-jwt' })).rejects.toThrow(UnauthorizedException);
        });
    });

    describe('getUserProfile', () => {
        it('never selects passwordHash', async () => {
            userRepo.findOne!.mockResolvedValue({ id: 3, username: 'ana', role: 'ADMIN' });

            await service.getUserProfile(3);

            const select = (userRepo.findOne!.mock.calls[0][0] as { select: string[] }).select;
            expect(select).not.toContain('passwordHash');
        });

        it('returns null for a user that is gone, rather than a half-built object', async () => {
            userRepo.findOne!.mockResolvedValue(null);

            await expect(service.getUserProfile(99)).resolves.toBeNull();
        });
    });

    describe('sessions', () => {
        // Thin delegations, but they are the whole of "log out actually logs you out" (E05/S7) and
        // nothing else asserted that they reach the session service at all.
        it('logout revokes the presented refresh token', async () => {
            await service.logout('r');
            expect(sessions.revoke).toHaveBeenCalledWith('r');
        });

        it('logout-all revokes only the calling user', async () => {
            await service.logoutEverywhere(7);
            expect(sessions.revokeAllForUser).toHaveBeenCalledWith(7);
        });

        it('listing sessions asks only for the calling user', async () => {
            await service.listSessions(7);
            expect(sessions.listActive).toHaveBeenCalledWith(7, undefined);
        });

        /** Terms §4.5: one session closed, among the caller's own. */
        it('closing a session asks for it among the calling user rows', async () => {
            await expect(service.closeSession(7, 42)).resolves.toEqual({ message: 'Session ended' });
            expect(sessions.revokeOne).toHaveBeenCalledWith(7, 42);
        });

        it('answers SESSION_NOT_FOUND for a session that is not the caller, as for one that never was', async () => {
            sessions.revokeOne.mockResolvedValue(false);

            await expect(service.closeSession(7, 42)).rejects.toMatchObject({ response: { error: 'SESSION_NOT_FOUND' } });
        });
    });
});
