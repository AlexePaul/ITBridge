import { CanActivate, ExecutionContext, Inject, Injectable, NotFoundException } from '@nestjs/common';
import type { Request } from 'express';

/**
 * Public routes that are written and not open yet, as `Controller.handler` — the API's half of
 * `PARKED_PAGES` in `apps/web/shared/parked-pages.ts`.
 *
 * The platform launches as an office tool, so the pages that call these are not built. The routes
 * still answered anybody who called them directly: a registration fills the approvals queue and
 * mails whatever address was typed, and a trial booking takes a real seat in a real group.
 *
 * Opening one is deleting its line here, together with its page's line in `parked-pages.ts`.
 *
 * `AuthController.claim` and the other links are not listed: they need a token only the platform
 * can have mailed. `forgotPassword` needs none, and writes nothing for an address with no account.
 */
export const PARKED_ROUTES: readonly string[] = [
    // `/auth/register`: a parent making an account.
    'AuthController.register',
    // `/proba`: the classes on offer, and booking one as a family nobody has spoken to.
    'TrialController.slots',
    'TrialController.book',
];

/** The list as the guard reads it. The integration suites replace it, to test what is parked. */
export const PARKED_ROUTES_TOKEN = 'PARKED_ROUTES';

/**
 * Answers a parked route with the 404 body of one that does not exist. A guard, so it runs before
 * the body is validated: a 400 naming the fields would say the route is there. The throttler still
 * runs first, so the rate-limit headers tell the two apart; this closes the route, it does not hide it.
 */
@Injectable()
export class ParkedRoutesGuard implements CanActivate {
    constructor(@Inject(PARKED_ROUTES_TOKEN) private readonly parked: readonly string[]) {}

    canActivate(context: ExecutionContext): boolean {
        if (!this.parked.includes(`${context.getClass().name}.${context.getHandler().name}`)) return true;
        const { method, originalUrl } = context.switchToHttp().getRequest<Request>();
        throw new NotFoundException(`Cannot ${method} ${originalUrl}`);
    }
}
