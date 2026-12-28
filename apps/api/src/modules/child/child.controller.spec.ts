import { ChildController } from './child.controller';
import { ChildService } from './child.service';
import { buildController, requestOf } from 'src/testing/controller.spec-helpers';
import { Role } from 'src/enum/role.enum';

describe('ChildController', () => {
    const build = () =>
        buildController(ChildController, ChildService, {
            createChild: jest.fn().mockResolvedValue({ id: 1 }),
            findChildren: jest.fn().mockResolvedValue([]),
            updateChild: jest.fn().mockResolvedValue({ id: 1 }),
            deleteChild: jest.fn().mockResolvedValue({ message: 'ok' }),
            assignChildToGroup: jest.fn().mockResolvedValue({ id: 1 }),
            removeChildFromGroup: jest.fn().mockResolvedValue({ id: 1 }),
        });

    const cases: [string, (c: ChildController) => Promise<unknown>][] = [
        ['createChild', (c) => c.createChild({ parentId: 1 } as never, requestOf(Role.ADMIN, 42, 'ana'))],
        ['updateChild', (c) => c.updateChild(7, {}, requestOf(Role.ADMIN, 42, 'ana'))],
        ['deleteChild', (c) => c.deleteChild(7, requestOf(Role.ADMIN, 42, 'ana'))],
    ];

    it.each(cases)('%s records the actor from the token', async (method, call) => {
        const { controller, service } = await build();

        await call(controller);

        expect((service[method as keyof typeof service] as jest.Mock).mock.calls[0].at(-1)).toEqual({ userId: 42, username: 'ana' });
    });
});
