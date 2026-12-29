import type { ClassSession } from 'src/entities/class-session.entity';
import type { User } from 'src/entities/user.entity';

/** What a screen calls an account: its name, or the username until somebody writes one. */
export const accountName = (user: Pick<User, 'name' | 'username'> | null): string | null => (user ? (user.name ?? user.username) : null);

/** Who takes a class: the substitute for that day, else the group's teacher. Needs both relations loaded. */
export function teacherOf(session: Pick<ClassSession, 'substitute'> & { group?: { teacher?: User | null } | null }): User | null {
    return session.substitute ?? session.group?.teacher ?? null;
}
