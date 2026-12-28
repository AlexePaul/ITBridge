import type { ISODateTime } from './common';

/**
 * Mirrors `Role` in `apps/api/src/enum/role.enum.ts`. One value: every account is the office's or the
 * upload agent's — families have none.
 */
export enum Role {
    ADMIN = 'ADMIN',
}

export interface User {
    id: number;
    username: string;
    role: Role;
    createdAt: ISODateTime;
}

/** What `GET /auth/me` returns. */
export type CurrentUser = User;
