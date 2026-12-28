import { BadRequestException, Injectable, Logger } from '@nestjs/common';
import { InjectRepository } from '@nestjs/typeorm';
import * as bcrypt from 'bcrypt';
import { Repository } from 'typeorm';
import { User } from 'src/entities/user.entity';
import { SessionService } from './session.service';

/** The shortest new password; the web form holds the same number (`useAuthForms.ts`). */
export const MIN_PASSWORD_LENGTH = 12;

const SALT_ROUNDS = 10;

/** Changing the password of the account you are signed in to. A forgotten one is `pnpm admin:create --reset-password`. */
@Injectable()
export class PasswordService {
    private readonly logger = new Logger('Password');

    constructor(
        @InjectRepository(User) private readonly userRepository: Repository<User>,
        private readonly sessions: SessionService,
    ) {}

    /**
     * Changing the password from inside the account.
     *
     * **The current password is required**, and not as ceremony: an access token lives fifteen
     * minutes and `AuthGuard` honours it without touching `sessions`, so a borrowed phone or a
     * forgotten session is enough to reach this route. Asking for what only the owner knows is what
     * stops the change being available to whoever merely has the tab open.
     *
     * The hash is `select: false`, so it is asked for by name here exactly as `AuthService.login`
     * does — the second reader the entity's comment warns will need to.
     */
    async change(userId: number, currentPassword: string, newPassword: string): Promise<void> {
        const user = await this.userRepository.createQueryBuilder('user').addSelect('user.passwordHash').where('user.id = :userId', { userId }).getOne();

        if (!user || !(await bcrypt.compare(currentPassword, user.passwordHash))) {
            throw new BadRequestException({
                message: 'Parola actuală nu este corectă.',
                error: 'CURRENT_PASSWORD_WRONG',
            });
        }

        const passwordHash = await bcrypt.hash(newPassword, SALT_ROUNDS);
        await this.userRepository.update({ id: userId }, { passwordHash });

        // **Every session, this one included.** Excluding the current one would need the caller's
        // refresh token, which this route does not take — it authenticates with an access token, and
        // `sessions` keys on the refresh. Rather than widen the request body to carry a credential
        // just to spare one re-login, the admin signs in again with the password they just chose.
        // That reads as confirmation rather than as failure, and it means "changed my password"
        // leaves nothing signed in anywhere, which is what somebody doing it out of worry expects.
        await this.sessions.revokeAllForUser(userId);

        this.logger.log(`Password changed for user ${userId}; sessions revoked.`);
    }
}
