import { HttpException } from '@nestjs/common';
import {
    FAILURE_WINDOW_MS,
    FIRST_BLOCK_MS,
    LONGEST_BLOCK_MS,
    MAX_FAILURES,
    addressKey,
    afterFailure,
    blockLengthFor,
    isBlocked,
    type LoginRecord,
} from './login-block.rules';
import { LoginBlockService } from './login-block.service';

const T0 = Date.UTC(2026, 11, 15, 9, 0);
const MINUTE = 60_000;

const failTimes = (count: number, start = T0, record?: LoginRecord): LoginRecord => {
    let current = record;
    for (let i = 0; i < count; i++) current = afterFailure(current, 'admin', start + i * 1000);
    return current as LoginRecord;
};

describe('the sign-in block rule', () => {
    it('lets four wrong passwords through and blocks on the fifth', () => {
        expect(isBlocked(failTimes(MAX_FAILURES - 1), T0 + MINUTE)).toBe(false);
        const blocked = failTimes(MAX_FAILURES);
        expect(isBlocked(blocked, T0 + MINUTE)).toBe(true);
        expect(isBlocked(blocked, T0 + FIRST_BLOCK_MS + MINUTE)).toBe(false);
    });

    it('counts only the last fifteen minutes', () => {
        const old = failTimes(MAX_FAILURES - 1);
        const later = afterFailure(old, 'admin', T0 + FAILURE_WINDOW_MS + MINUTE);
        expect(isBlocked(later, T0 + FAILURE_WINDOW_MS + 2 * MINUTE)).toBe(false);
        expect(later.failures).toHaveLength(1);
    });

    it('doubles the block each time the address earns another, up to a day', () => {
        expect(blockLengthFor(1)).toBe(FIRST_BLOCK_MS);
        expect(blockLengthFor(2)).toBe(2 * FIRST_BLOCK_MS);
        expect(blockLengthFor(3)).toBe(4 * FIRST_BLOCK_MS);
        expect(blockLengthFor(40)).toBe(LONGEST_BLOCK_MS);

        const first = failTimes(MAX_FAILURES);
        const second = failTimes(MAX_FAILURES, T0 + FIRST_BLOCK_MS + MINUTE, first);
        expect(second.strikes).toBe(2);
        expect((second.blockedUntil ?? 0) - second.lastFailureAt).toBe(2 * FIRST_BLOCK_MS);
    });

    it('counts an IPv4 address as itself, wrapped or not, and an IPv6 address as its /64', () => {
        expect(addressKey('203.0.113.7')).toBe('203.0.113.7');
        expect(addressKey('::ffff:203.0.113.7')).toBe('203.0.113.7');
        expect(addressKey('2a02:2f0b:1234:5678:aaaa:bbbb:cccc:dddd')).toBe('2a02:2f0b:1234:5678::/64');
        expect(addressKey('2A02:2F0B:1234:5678::1')).toBe('2a02:2f0b:1234:5678::/64');
        expect(addressKey('2a02:2f0b::1')).toBe('2a02:2f0b:0:0::/64');
        expect(addressKey('::1')).toBe('0:0:0:0::/64');
        expect(addressKey(undefined)).toBe('unknown');
    });
});

describe('LoginBlockService', () => {
    const ADDRESS = '203.0.113.7';
    let service: LoginBlockService;
    let previous: string | undefined;

    beforeEach(() => {
        previous = process.env.RATE_LIMIT_ENABLED;
        delete process.env.RATE_LIMIT_ENABLED;
        service = new LoginBlockService();
    });

    afterEach(() => {
        if (previous === undefined) delete process.env.RATE_LIMIT_ENABLED;
        else process.env.RATE_LIMIT_ENABLED = previous;
    });

    const failFive = (address = ADDRESS, username = 'admin') => {
        for (let i = 0; i < MAX_FAILURES; i++) service.recordFailure(address, username, T0 + i);
    };

    it('refuses a blocked address with 429 LOGIN_BLOCKED, and only that address', () => {
        failFive();
        try {
            service.assertMaySignIn(ADDRESS, T0 + MINUTE);
            throw new Error('expected a refusal');
        } catch (error) {
            expect(error).toBeInstanceOf(HttpException);
            expect((error as HttpException).getStatus()).toBe(429);
            expect((error as HttpException).getResponse()).toMatchObject({ error: 'LOGIN_BLOCKED' });
        }
        expect(() => service.assertMaySignIn('198.51.100.1', T0 + MINUTE)).not.toThrow();
    });

    it('lets the address back in once the block has run out', () => {
        failFive();
        expect(() => service.assertMaySignIn(ADDRESS, T0 + FIRST_BLOCK_MS + MINUTE)).not.toThrow();
    });

    it('lists the blocks in force with the last username tried, and nothing else', () => {
        failFive(ADDRESS, 'Maria');
        service.recordFailure('198.51.100.1', 'admin', T0);
        expect(service.list(T0 + MINUTE)).toEqual([
            { address: ADDRESS, blockedUntil: new Date(T0 + 4 + FIRST_BLOCK_MS).toISOString(), lastUsername: 'Maria', strikes: 1 },
        ]);
        expect(service.list(T0 + FIRST_BLOCK_MS + MINUTE)).toEqual([]);
    });

    it('is lifted by an admin, history included', () => {
        failFive();
        expect(service.lift(ADDRESS, 'admin')).toBe(true);
        expect(() => service.assertMaySignIn(ADDRESS, T0 + MINUTE)).not.toThrow();
        expect(service.lift(ADDRESS, 'admin')).toBe(false);

        // Clean again: it takes five more, and the next block is a first one.
        for (let i = 0; i < MAX_FAILURES - 1; i++) service.recordFailure(ADDRESS, 'admin', T0 + MINUTE + i);
        expect(() => service.assertMaySignIn(ADDRESS, T0 + 2 * MINUTE)).not.toThrow();
    });

    it('clears a username’s wrong passwords when that username gets in, and nobody else’s', () => {
        for (let i = 0; i < MAX_FAILURES - 1; i++) service.recordFailure(ADDRESS, 'Maria', T0 + i);
        service.recordSuccess(ADDRESS, 'maria');
        service.recordFailure(ADDRESS, 'maria', T0 + 10);
        expect(() => service.assertMaySignIn(ADDRESS, T0 + MINUTE)).not.toThrow();

        // Somebody with an account of their own cannot use it to reset the count on another.
        for (let i = 0; i < MAX_FAILURES - 2; i++) service.recordFailure(ADDRESS, 'admin', T0 + 20 + i);
        service.recordSuccess(ADDRESS, 'intrus');
        service.recordFailure(ADDRESS, 'admin', T0 + 40);
        expect(() => service.assertMaySignIn(ADDRESS, T0 + MINUTE)).toThrow(HttpException);
    });

    it('does nothing with the rate limit switched off', () => {
        process.env.RATE_LIMIT_ENABLED = 'false';
        failFive();
        expect(() => service.assertMaySignIn(ADDRESS, T0 + MINUTE)).not.toThrow();
        expect(service.list(T0 + MINUTE)).toEqual([]);
    });
});
