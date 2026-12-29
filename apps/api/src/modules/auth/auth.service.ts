import { Injectable, NotFoundException, UnauthorizedException } from '@nestjs/common';
import { InjectRepository } from '@nestjs/typeorm';
import { User } from 'src/entities/user.entity';
import { Repository } from 'typeorm';
import * as bcrypt from 'bcrypt';
import { randomUUID } from 'crypto';
import { LoginDto } from 'src/modules/auth/dto/login.dto';
import { JwtService } from '@nestjs/jwt';
import { RefreshTokenDto } from 'src/modules/auth/dto/refreshToken.dto';
import { jwtConstants } from 'src/constants/jwtConstants';
import { SessionService } from './session.service';
import { LoginBlockService } from './login-block.service';

@Injectable()
export class AuthService {
    constructor(
        @InjectRepository(User)
        private userRepository: Repository<User>,
        private jwtService: JwtService,
        private sessionService: SessionService,
        private loginBlocks: LoginBlockService,
    ) {}

    /** When a refresh token issued now stops being accepted. */
    private refreshExpiry(): Date {
        return new Date(Date.now() + jwtConstants.refreshTokenExpiration * 1000);
    }

    async login(loginDto: LoginDto, userAgent?: string, address?: string) {
        // Before anything is read: an address that has guessed wrong too often is told so whatever
        // it sends now, the right password included (`login-block.rules.ts`).
        this.loginBlocks.assertMaySignIn(address);

        // `addSelect`, because the column is `select: false` on the entity: this is the one place in
        // the application that needs the hash, and the only one that asks for it.
        const user = await this.userRepository
            .createQueryBuilder('user')
            .addSelect('user.passwordHash')
            .where('lower(user.username) = lower(:username)', { username: loginDto.username })
            .getOne();

        if (!user) {
            this.loginBlocks.recordFailure(address, loginDto.username);
            throw new UnauthorizedException('Invalid credentials');
        }

        const isPasswordValid = await bcrypt.compare(loginDto.password, user.passwordHash);

        if (!isPasswordValid) {
            this.loginBlocks.recordFailure(address, loginDto.username);
            throw new UnauthorizedException('Invalid credentials');
        }
        this.loginBlocks.recordSuccess(address, loginDto.username);

        const tokens = this.generateTokens(user.id, user.username, user.role);
        await this.sessionService.startSession(user, tokens.refreshToken, this.refreshExpiry(), userAgent);

        return {
            accessToken: tokens.accessToken,
            refreshToken: tokens.refreshToken,
            message: 'Login successful',
        };
    }

    async refreshToken(refreshTokenDto: RefreshTokenDto, userAgent?: string) {
        const refreshToken = refreshTokenDto.refreshToken;
        let payload: { sub: number };
        try {
            payload = this.jwtService.verify(refreshToken, {
                secret: jwtConstants.refreshTokenSecret,
            });
        } catch {
            throw new UnauthorizedException('Invalid refresh token');
        }

        const user = await this.userRepository.findOne({
            where: { id: payload.sub },
        });

        if (!user) {
            throw new UnauthorizedException('Invalid refresh token');
        }
        // Rotation: the presented token is consumed and replaced. A signature that verifies is no
        // longer enough — the token also has to be the live one for its session.
        const tokens = this.generateTokens(user.id, user.username, user.role);
        await this.sessionService.rotate(refreshToken, tokens.refreshToken, this.refreshExpiry(), userAgent);

        return {
            accessToken: tokens.accessToken,
            refreshToken: tokens.refreshToken,
            message: 'Token refreshed successfully',
        };
    }

    /** Real logout: the refresh token stops working immediately, rather than in seven days. */
    async logout(refreshToken: string): Promise<{ message: string }> {
        await this.sessionService.revoke(refreshToken);
        return { message: 'Logged out' };
    }

    async logoutEverywhere(userId: number): Promise<{ message: string }> {
        await this.sessionService.revokeAllForUser(userId);
        return { message: 'All sessions ended' };
    }

    /** Closes one of the caller's own sessions — terms §4.5. 404 for an id that is not theirs, as for one that never was. */
    async closeSession(userId: number, sessionId: number): Promise<{ message: string }> {
        if (!(await this.sessionService.revokeOne(userId, sessionId))) {
            throw new NotFoundException({ message: 'Session not found', error: 'SESSION_NOT_FOUND' });
        }
        return { message: 'Session ended' };
    }

    async listSessions(userId: number, currentRefreshToken?: string) {
        return this.sessionService.listActive(userId, currentRefreshToken);
    }

    /** Who is signed in. */
    async getUserProfile(userId: number) {
        return this.userRepository.findOne({ where: { id: userId }, select: ['id', 'username', 'name', 'role', 'createdAt'] });
    }

    private generateTokens(userId: number, username: string, role: string) {
        const accessTokenPayload = { sub: userId, username, role };

        // `jti` is what makes two refresh tokens distinct. Without it the payload is just `{ sub }`
        // plus second-resolution `iat`/`exp`, so two logins within the same second produce a
        // byte-identical JWT — and the sessions table, which keys on the token hash, rejects the
        // second one as a duplicate.
        const refreshTokenPayload = { sub: userId, jti: randomUUID() };

        const accessToken = this.jwtService.sign(accessTokenPayload, {
            secret: jwtConstants.accessTokenSecret,
            expiresIn: jwtConstants.accessTokenExpiration,
        });

        const refreshToken = this.jwtService.sign(refreshTokenPayload, {
            secret: jwtConstants.refreshTokenSecret,
            expiresIn: jwtConstants.refreshTokenExpiration,
        });
        return {
            accessToken: accessToken,
            refreshToken: refreshToken,
        };
    }
}
