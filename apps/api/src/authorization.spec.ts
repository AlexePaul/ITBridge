import 'reflect-metadata';
import * as fs from 'fs';
import * as path from 'path';
import { PATH_METADATA, METHOD_METADATA, GUARDS_METADATA } from '@nestjs/common/constants';
import { RequestMethod } from '@nestjs/common';
import { AuthGuard } from './guards/auth.guard';
import { RolesGuard } from './guards/role.guard';
import { ADMIN_ONLY_KEY, ROLE_KEY } from './decorators/role.decorator';
import { Role } from './enum/role.enum';

import { CONTROLLERS } from './testing/controllers';

/** Endpoints allowed to be public, with the reason. Everything else must carry AuthGuard. */
const PUBLIC_ALLOWLIST = new Set([
    'AuthController.login',
    'AuthController.refresh', // authenticates itself, through the refresh token
    // Logging out must work when the access token has already expired, which is the common case.
    // The refresh token in the body is the credential, and revoking an unknown one does nothing.
    'AuthController.logout',
    // A liveness/readiness checker has no credentials, and neither endpoint reveals anything.
    'HealthController.health',
    'HealthController.ready',
    // E20/S2. Booking a trial is public by decision, not by omission: it is a lead, not an
    // enrolment, and requiring an account first would put the school's own sign-up barrier in front
    // of the thing that exists to lower it. Neither endpoint creates a `User` or reveals a family:
    // the read offers group names and hours the website already publishes, and the write only adds.
    // Both are throttled well below the global bucket.
    'TrialController.slots',
    'TrialController.book',
    // E17/S4. The way out of marketing, from inside a marketing message. Public by necessity, not
    // by omission: Legea 506/2004 art. 12 asks that refusing be possible from the message, and GDPR
    // art. 7 alin. 3 that it be no harder than consenting — a login would be harder than the
    // checkbox that started them. The token is the whole credential, it only ever turns the
    // preference off, and the answer is the same whether or not it named anybody.
    'UnsubscribeController.unsubscribe',
    // The invoice link the office sends on WhatsApp. The families have no account, so the random id
    // is the credential, and each answers for that one invoice only.
    'PublicInvoiceController.read',
    'PublicInvoiceController.pdf',
]);

interface Handler {
    controller: string;
    method: string;
    key: string;
    httpMethod: string;
    route: string;
    guards: unknown[];
    roles: Role[] | undefined;
    adminOnly: boolean;
}

function handlersOf(controller: new (...args: never[]) => object): Handler[] {
    const proto = controller.prototype as Record<string, unknown>;
    const classGuards = (Reflect.getMetadata(GUARDS_METADATA, controller) as unknown[]) ?? [];
    const basePath = (Reflect.getMetadata(PATH_METADATA, controller) as string) ?? '';

    return Object.getOwnPropertyNames(proto)
        .filter((name) => name !== 'constructor' && typeof proto[name] === 'function')
        .filter((name) => Reflect.hasMetadata(METHOD_METADATA, proto[name] as object))
        .map((name) => {
            const fn = proto[name] as object;
            const methodGuards = (Reflect.getMetadata(GUARDS_METADATA, fn) as unknown[]) ?? [];
            return {
                controller: controller.name,
                method: name,
                key: `${controller.name}.${name}`,
                httpMethod: RequestMethod[Reflect.getMetadata(METHOD_METADATA, fn) as number],
                route: `/${basePath}${(Reflect.getMetadata(PATH_METADATA, fn) as string) || ''}`.replace(/\/+/g, '/'),
                guards: [...classGuards, ...methodGuards],
                roles: Reflect.getMetadata(ROLE_KEY, fn) as Role[] | undefined,
                adminOnly: Reflect.getMetadata(ADMIN_ONLY_KEY, fn) === true,
            };
        });
}

const HANDLERS = CONTROLLERS.flatMap(handlersOf);

describe('authorization matrix', () => {
    it('covers every controller file on disk', () => {
        // The list in `testing/controllers.ts` is still written by hand, so this is what stops it
        // being forgotten. A whole controller missing from it used to opt every one of its
        // endpoints out of the matrix silently — which is exactly what happened to HealthController
        // when it was added, while the docs claimed the coverage was automatic.
        const modulesDir = path.join(__dirname, 'modules');
        const onDisk = fs
            .readdirSync(modulesDir, { withFileTypes: true })
            .filter((entry) => entry.isDirectory())
            .flatMap((entry) =>
                fs
                    .readdirSync(path.join(modulesDir, entry.name))
                    .filter((file) => file.endsWith('.controller.ts'))
                    .map((file) => path.join(entry.name, file)),
            );

        const known = new Set(CONTROLLERS.map((c) => c.name));
        const missing = onDisk.filter((file) => {
            const source = fs.readFileSync(path.join(modulesDir, file), 'utf8');
            const names = [...source.matchAll(/export class (\w+)/g)].map((m) => m[1]);
            return names.length > 0 && !names.some((name) => known.has(name));
        });

        expect(missing).toEqual([]);
    });

    it('finds handlers in every controller', () => {
        // A safety net for the test itself: if reflection breaks, everything below would pass empty.
        expect(HANDLERS.length).toBeGreaterThan(20);
        for (const controller of CONTROLLERS) {
            expect(handlersOf(controller).length).toBeGreaterThan(0);
        }
    });

    describe.each(HANDLERS.map((h) => [h.key, h] as const))('%s', (_key, handler) => {
        it('is protected by AuthGuard, or explicitly public', () => {
            if (PUBLIC_ALLOWLIST.has(handler.key)) {
                expect(handler.guards).not.toContain(AuthGuard);
                return;
            }
            expect(handler.guards).toContain(AuthGuard);
        });

        it('brings RolesGuard along whenever it requires a role', () => {
            if (handler.roles === undefined) return;
            expect(handler.guards).toContain(RolesGuard);
        });

        it('does not declare RolesGuard without requiring a role', () => {
            // A RolesGuard with no @Roles lets everything through — a false sense of safety.
            if (!handler.guards.includes(RolesGuard)) return;
            expect(handler.roles).toBeDefined();
        });
    });

    it('keeps from a teacher the accounts, and nothing else', () => {
        // Everything else a teacher may do as an admin does (`RolesGuard`); a line added or lost here is a decision.
        expect(HANDLERS.filter((h) => h.adminOnly).map((h) => h.key)).toEqual(['UserController.create', 'UserController.update', 'UserController.remove']);
    });

    describe('writes are reserved for admins', () => {
        const WRITE_METHODS = ['POST', 'PUT', 'PATCH', 'DELETE'];

        /**
         * Writes reachable without the admin role, each with its reason. The list is explicit
         * precisely so that opening one up becomes a decision rather than an oversight.
         */
        const OPEN_WRITES = new Set([
            'AuthController.login',
            'AuthController.refresh',
            'AuthController.logout',
            // E20/S2. It writes a lead, and with it a shell profile, a child and a trial enrolment,
            // through the same `EnrollmentService` every admin screen uses, so it cannot exceed a
            // group's capacity. Parked today: `common/parked-routes.ts`.
            'TrialController.book',
            // E17/S4. It writes one boolean, in one direction, on the row a random 32-byte token names.
            'UnsubscribeController.unsubscribe',
        ]);

        const writes = HANDLERS.filter((h) => WRITE_METHODS.includes(h.httpMethod));

        it('has writes to check', () => {
            expect(writes.length).toBeGreaterThan(10);
        });

        it.each(writes.filter((h) => !OPEN_WRITES.has(h.key)).map((h) => [h.key, h] as const))('%s cere rolul ADMIN', (_key, handler) => {
            expect(handler.roles).toEqual([Role.ADMIN]);
        });
    });
});
