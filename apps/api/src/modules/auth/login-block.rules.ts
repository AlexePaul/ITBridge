/**
 * When an address is stopped from signing in — the rule, with no clock and no storage in it.
 *
 * Five wrong passwords from one address within fifteen minutes block that address from signing in:
 * fifteen minutes the first time, doubling each time it happens again, a day at most. The block is
 * on the address, not on the account: blocking the account would let anybody lock the office out by
 * typing its username.
 *
 * Three things are deliberate:
 *
 *  - **Only signing in is blocked.** A session that already exists goes on working, which is the
 *    way out for an office behind one shared address: whoever is still signed in lifts the block
 *    from „Starea platformei".
 *  - **A right password clears that username's wrong ones, and nobody else's.** Somebody who
 *    mistypes twice and then gets in starts clean; somebody who holds one account cannot use it to
 *    wipe the count between guesses at another.
 *  - **An IPv6 address is its /64.** A home connection is handed a whole /64, so counting single
 *    addresses there would count nothing.
 */

export const MAX_FAILURES = 5;
export const FAILURE_WINDOW_MS = 15 * 60_000;
export const FIRST_BLOCK_MS = 15 * 60_000;
export const LONGEST_BLOCK_MS = 24 * 60 * 60_000;
/** A record with no block in force and nothing recent is forgotten after this long. */
export const FORGET_AFTER_MS = 24 * 60 * 60_000;

export interface LoginFailure {
    at: number;
    username: string;
}

export interface LoginRecord {
    failures: LoginFailure[];
    blockedUntil: number | null;
    /** How many times this address has been blocked; decides how long the next block lasts. */
    strikes: number;
    lastFailureAt: number;
    lastUsername: string;
}

export const blockLengthFor = (strikes: number): number => Math.min(FIRST_BLOCK_MS * 2 ** Math.max(0, strikes - 1), LONGEST_BLOCK_MS);

export const isBlocked = (record: LoginRecord | undefined, now: number): boolean => record?.blockedUntil != null && record.blockedUntil > now;

export const isForgettable = (record: LoginRecord, now: number): boolean =>
    !isBlocked(record, now) && now - Math.max(record.lastFailureAt, record.blockedUntil ?? 0) > FORGET_AFTER_MS;

export const afterFailure = (record: LoginRecord | undefined, username: string, now: number): LoginRecord => {
    const recent = (record?.failures ?? []).filter((failure) => now - failure.at < FAILURE_WINDOW_MS);
    const failures = [...recent, { at: now, username: username.toLowerCase() }];
    const strikes = record?.strikes ?? 0;

    if (failures.length < MAX_FAILURES) {
        return { failures, blockedUntil: record?.blockedUntil ?? null, strikes, lastFailureAt: now, lastUsername: username };
    }
    // The count starts again after a block: the five that earned it are spent.
    return {
        failures: [],
        blockedUntil: now + blockLengthFor(strikes + 1),
        strikes: strikes + 1,
        lastFailureAt: now,
        lastUsername: username,
    };
};

export const afterSuccess = (record: LoginRecord, username: string): LoginRecord => ({
    ...record,
    failures: record.failures.filter((failure) => failure.username !== username.toLowerCase()),
});

/**
 * The key an address is counted under: an IPv4 address as it is (also when it arrives wrapped as
 * `::ffff:1.2.3.4`), an IPv6 address as its /64. Anything unreadable is its own key, so a strange
 * value is still counted rather than waved through.
 */
export const addressKey = (address: string | undefined): string => {
    const raw = (address ?? '').trim().toLowerCase();
    if (!raw) return 'unknown';

    const mapped = /^::ffff:(\d+\.\d+\.\d+\.\d+)$/.exec(raw);
    if (mapped) return mapped[1];
    if (!raw.includes(':')) return raw;

    const [head, tail = ''] = raw.split('::');
    const left = head ? head.split(':') : [];
    const right = raw.includes('::') && tail ? tail.split(':') : [];
    const groups = raw.includes('::') ? [...left, ...Array<string>(Math.max(0, 8 - left.length - right.length)).fill('0'), ...right] : left;
    if (groups.length !== 8) return raw;

    return `${groups
        .slice(0, 4)
        .map((group) => group.replace(/^0+(?=.)/, ''))
        .join(':')}::/64`;
};
