import { HttpException, HttpStatus, Injectable, Logger } from '@nestjs/common';
import { addressKey, afterFailure, afterSuccess, isBlocked, isForgettable, type LoginRecord } from './login-block.rules';

/** Past this many addresses, the ones with nothing in force are swept before another is added. */
const SWEEP_ABOVE = 1000;

/**
 * Which addresses may not sign in right now — see `login-block.rules.ts` for the rule.
 *
 * Kept in memory, deliberately. The API runs as one process (the scheduler already requires it),
 * and a block is worth fifteen minutes to a day: a table would make an IP address a stored personal
 * datum with a retention rule, to save a count that a restart may as well clear. The consequence,
 * written down in the runbook: a deploy or a `pm2 reload` lifts every block.
 *
 * `RATE_LIMIT_ENABLED=false` turns it off together with the throttler, for the same reason and the
 * same deployments.
 */
/** A block as an admin sees it; `LoginBlock` in the contract is the same shape on the wire. */
export interface LoginBlockView {
    address: string;
    blockedUntil: string;
    lastUsername: string;
    strikes: number;
}

@Injectable()
export class LoginBlockService {
    private readonly logger = new Logger(LoginBlockService.name);
    private readonly records = new Map<string, LoginRecord>();

    private get enabled(): boolean {
        return process.env.RATE_LIMIT_ENABLED !== 'false';
    }

    /** Refuses before the password is looked at: a blocked address learns nothing from a guess. */
    assertMaySignIn(address: string | undefined, now = Date.now()): void {
        if (!this.enabled) return;
        const record = this.records.get(addressKey(address));
        if (!isBlocked(record, now)) return;

        throw new HttpException(
            { message: 'Too many wrong passwords from this address; signing in is blocked for a while', error: 'LOGIN_BLOCKED' },
            HttpStatus.TOO_MANY_REQUESTS,
        );
    }

    recordFailure(address: string | undefined, username: string, now = Date.now()): void {
        if (!this.enabled) return;
        const key = addressKey(address);
        if (!this.records.has(key) && this.records.size >= SWEEP_ABOVE) this.sweep(now);

        const before = this.records.get(key);
        const after = afterFailure(before, username, now);
        this.records.set(key, after);
        if (isBlocked(after, now) && !isBlocked(before, now)) {
            this.logger.warn(`Sign-in blocked for ${key} until ${new Date(after.blockedUntil ?? now).toISOString()}`);
        }
    }

    recordSuccess(address: string | undefined, username: string): void {
        const key = addressKey(address);
        const record = this.records.get(key);
        if (record) this.records.set(key, afterSuccess(record, username));
    }

    /** The blocks in force, the one that ends last first. */
    list(now = Date.now()): LoginBlockView[] {
        return [...this.records.entries()]
            .filter(([, record]) => isBlocked(record, now))
            .map(([address, record]) => ({
                address,
                blockedUntil: new Date(record.blockedUntil ?? now).toISOString(),
                lastUsername: record.lastUsername,
                strikes: record.strikes,
            }))
            .sort((a, b) => b.blockedUntil.localeCompare(a.blockedUntil));
    }

    /**
     * An admin's override: the address may sign in again, and its history goes with the block, so
     * a colleague who mistyped is not one mistake away from an hour.
     */
    lift(address: string, actorUsername: string): boolean {
        const lifted = this.records.delete(address);
        if (lifted) this.logger.log(`Sign-in block on ${address} lifted by ${actorUsername}`);
        return lifted;
    }

    private sweep(now: number): void {
        for (const [key, record] of this.records) {
            if (isForgettable(record, now)) this.records.delete(key);
        }
    }
}
