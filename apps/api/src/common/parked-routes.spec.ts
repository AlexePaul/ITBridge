import { METHOD_METADATA } from '@nestjs/common/constants';
import { CONTROLLERS } from 'src/testing/controllers';
import { PARKED_ROUTES } from './parked-routes';

describe('parked routes', () => {
    // The list is text, so a renamed handler would leave its line matching nothing — and the route
    // open again, with nobody having decided it.
    // One test over the list, not `it.each`: jest refuses an empty table, and the list is meant to end up empty.
    it('names only handlers that exist', () => {
        const unknown = PARKED_ROUTES.filter((key) => {
            const [controllerName, handlerName] = key.split('.');
            const controller = CONTROLLERS.find((candidate) => candidate.name === controllerName);
            const handler = (controller?.prototype as Record<string, unknown> | undefined)?.[handlerName];
            return typeof handler !== 'function' || !Reflect.hasMetadata(METHOD_METADATA, handler);
        });

        expect(unknown).toEqual([]);
    });
});
