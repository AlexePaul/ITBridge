import { METHOD_METADATA } from '@nestjs/common/constants';
import { CONTROLLERS } from 'src/testing/controllers';
import { PARKED_ROUTES } from './parked-routes';

describe('parked routes', () => {
    // The list is text, so a renamed handler would leave its line matching nothing — and the route
    // open again, with nobody having decided it.
    it.each([...PARKED_ROUTES])('%s names a handler that exists', (key) => {
        const [controllerName, handlerName] = key.split('.');
        const controller = CONTROLLERS.find((candidate) => candidate.name === controllerName);
        const handler = (controller?.prototype as Record<string, unknown> | undefined)?.[handlerName];

        expect(typeof handler).toBe('function');
        expect(Reflect.hasMetadata(METHOD_METADATA, handler as object)).toBe(true);
    });
});
