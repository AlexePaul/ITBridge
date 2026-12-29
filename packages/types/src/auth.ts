import type { ISODateTime } from './common';

/**
 * One open session of the caller — `GET` and `POST /auth/sessions` (terms §4.5). `createdAt` is when
 * the refresh token in it was issued, which a rotation renews; `current` marks the session of the
 * refresh token the caller sent, and is always `false` on the `GET`.
 */
export interface ActiveSession {
    id: number;
    createdAt: ISODateTime;
    expiresAt: ISODateTime;
    userAgent: string | null;
    current: boolean;
}

export interface LoginResponse {
    accessToken: string;
    refreshToken: string;
}

/**
 * An address that may not sign in right now: five wrong passwords in fifteen minutes. An IPv4
 * address as it is, an IPv6 one as its /64. `GET /auth/login-blocks`, the office's alone.
 */
export interface LoginBlock {
    address: string;
    /** When the block runs out by itself, as an instant. */
    blockedUntil: string;
    /** The username of the last wrong attempt, as it was typed. */
    lastUsername: string;
    /** How many times in a row this address has been blocked; each one lasts twice the last. */
    strikes: number;
}
