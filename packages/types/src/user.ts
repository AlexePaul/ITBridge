import type { ISODateTime } from './common';

/**
 * Mirrors `Role` in `apps/api/src/enum/role.enum.ts`. A teacher does everything an admin does, except
 * the accounts themselves. Families have no account.
 */
export enum Role {
    ADMIN = 'ADMIN',
    TEACHER = 'TEACHER',
}

export interface User {
    id: number;
    username: string;
    /** What the school calls them: „Ana”. `null` until somebody writes it; screens fall back to the username. */
    name: string | null;
    role: Role;
    createdAt: ISODateTime;
}

/** What `GET /auth/me` returns. */
export type CurrentUser = User;

/** Body for `POST /users`: the admin opens an account for a teacher. */
export interface CreateTeacherPayload {
    name: string;
    username: string;
    password: string;
}

/** Body for `PUT /users/:id`. A password only for a teacher's account: an admin changes their own from inside it. */
export interface UpdateAccountPayload {
    name?: string;
    username?: string;
    password?: string;
}
