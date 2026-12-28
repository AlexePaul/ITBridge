import { ProfileController } from './profile.controller';
import { ProfileService } from './profile.service';
import { buildController, requestOf } from 'src/testing/controller.spec-helpers';
import { Role } from 'src/enum/role.enum';

describe('ProfileController', () => {
    const build = () =>
        buildController(ProfileController, ProfileService, {
            createProfile: jest.fn().mockResolvedValue({ id: 1 }),
            findProfiles: jest.fn().mockResolvedValue([]),
            updateProfile: jest.fn().mockResolvedValue({ id: 1 }),
            deleteProfile: jest.fn().mockResolvedValue(undefined),
        });

    /** Who is acting must come from the token, never from body or query. */
    const cases: [string, (c: ProfileController) => Promise<unknown>][] = [
        ['createProfile', (c) => c.createProfile(requestOf(Role.ADMIN, 42, 'ana'), { firstName: 'A', lastName: 'B' })],
        ['updateProfile', (c) => c.updateProfile(requestOf(Role.ADMIN, 42, 'ana'), {}, 7)],
        ['deleteProfile', (c) => c.deleteProfile(requestOf(Role.ADMIN, 42, 'ana'), 7)],
    ];

    it.each(cases)('%s records the actor from the token', async (method, call) => {
        const { controller, service } = await build();
        await call(controller);
        expect((service[method as keyof typeof service] as jest.Mock).mock.calls[0].at(-1)).toEqual({ userId: 42, username: 'ana' });
    });
});
