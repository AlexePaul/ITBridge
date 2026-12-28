import { AuthController } from './auth.controller';
import { AuthService } from './auth.service';
import { PasswordService } from './password.service';
import { buildController, requestOf } from 'src/testing/controller.spec-helpers';
import { Role } from 'src/enum/role.enum';
import { LoginBlockService } from './login-block.service';
import type { Request as ExpressRequest } from 'express';

describe('AuthController', () => {
    const passwords = { change: jest.fn().mockResolvedValue(undefined) };

    const build = () =>
        buildController(
            AuthController,
            AuthService,
            {
                login: jest.fn().mockResolvedValue({ accessToken: 'a', refreshToken: 'r' }),
                refreshToken: jest.fn().mockResolvedValue({ accessToken: 'a', refreshToken: 'r2' }),
                getUserProfile: jest.fn().mockResolvedValue({ id: 42 }),
                logout: jest.fn().mockResolvedValue({ message: 'Logged out' }),
                logoutEverywhere: jest.fn().mockResolvedValue({ message: 'All sessions ended' }),
                listSessions: jest.fn().mockResolvedValue([]),
            },
            [{ provide: PasswordService, useValue: passwords }, LoginBlockService],
        );

    it('passes credentials to the service without touching them', async () => {
        const { controller, service } = await build();
        const dto = { username: 'ana', password: 'secret' };
        const request = { ip: '203.0.113.7' } as ExpressRequest;
        await controller.login(dto, request, 'jest');
        // The client's address goes with them: the block on repeated wrong passwords is per address.
        expect(service.login).toHaveBeenCalledWith(dto, 'jest', '203.0.113.7');
    });

    it('refresh delegates to the service', async () => {
        const { controller, service } = await build();
        await controller.refresh({ refreshToken: 'r' }, 'jest');
        expect(service.refreshToken).toHaveBeenCalledWith({ refreshToken: 'r' }, 'jest');
    });

    it('logout hands the refresh token to the service, and needs no access token', async () => {
        const { controller, service } = await build();
        await controller.logout({ refreshToken: 'r' });
        expect(service.logout).toHaveBeenCalledWith('r');
    });

    it("logout-all revokes only the caller's own sessions", async () => {
        const { controller, service } = await build();
        await controller.logoutEverywhere(requestOf(Role.ADMIN, 42));
        expect(service.logoutEverywhere).toHaveBeenCalledWith(42);
    });

    it("sessions lists only the caller's own", async () => {
        const { controller, service } = await build();
        await controller.sessionsWithCurrent(requestOf(Role.ADMIN, 42), {});
        expect(service.listSessions).toHaveBeenCalledWith(42, undefined);
    });

    it('/me reads identity from the token, not from the request', async () => {
        const { controller, service } = await build();
        await controller.getProfile(requestOf(Role.ADMIN, 42));
        expect(service.getUserProfile).toHaveBeenCalledWith(42);
    });
    describe('the password route', () => {
        it('change-password identifies the account from the token, never from the body', async () => {
            const { controller } = await build();

            await controller.changePassword(requestOf(Role.ADMIN, 42), {
                currentPassword: 'veche',
                newPassword: 'noua',
            });

            expect(passwords.change).toHaveBeenCalledWith(42, 'veche', 'noua');
        });
    });
});
