import { Controller, Post, Body, Get, UseGuards, Request, Req, HttpCode, Headers, Delete, Param, ParseIntPipe, NotFoundException } from '@nestjs/common';
import type { Request as ExpressRequest } from 'express';
import { ApiResponse, ApiBearerAuth } from '@nestjs/swagger';
import { Throttle } from '@nestjs/throttler';
import { AuthService } from './auth.service';
import { LoginDto } from 'src/modules/auth/dto/login.dto';
import { RefreshTokenDto } from 'src/modules/auth/dto/refreshToken.dto';
import { ChangePasswordDto } from 'src/modules/auth/dto/changePassword.dto';
import { ListSessionsDto } from 'src/modules/auth/dto/listSessions.dto';
import { PasswordService } from './password.service';
import { AuthGuard } from 'src/guards/auth.guard';
import { RolesGuard } from 'src/guards/role.guard';
import { Roles } from 'src/decorators/role.decorator';
import { Role } from 'src/enum/role.enum';
import { LiftLoginBlockDto } from 'src/modules/auth/dto/liftLoginBlock.dto';
import { LoginBlockService } from './login-block.service';
import type { AuthenticatedRequest } from 'src/types/authenticated-request';

@Controller('auth')
export class AuthController {
    constructor(
        private readonly authService: AuthService,
        private readonly passwords: PasswordService,
        private readonly loginBlocks: LoginBlockService,
    ) {}

    @Throttle({ default: { ttl: 60_000, limit: 10 } })
    @Post('login')
    @HttpCode(200)
    @ApiResponse({ status: 200, description: 'Login successful' })
    @ApiResponse({ status: 401, description: 'Invalid credentials' })
    @ApiResponse({ status: 429, description: 'Too many wrong passwords from this address' })
    async login(@Body() loginDto: LoginDto, @Req() request: ExpressRequest, @Headers('user-agent') userAgent?: string) {
        // `request.ip` is the client's own address: `main.ts` trusts exactly one proxy, Caddy.
        return this.authService.login(loginDto, userAgent, request.ip);
    }

    /**
     * The addresses that may not sign in right now — five wrong passwords in fifteen minutes
     * (`login-block.rules.ts`). For the office: a colleague who mistyped is on this list.
     */
    @Get('login-blocks')
    @ApiBearerAuth()
    @UseGuards(AuthGuard, RolesGuard)
    @Roles(Role.ADMIN)
    @ApiResponse({ status: 200, description: 'The sign-in blocks in force' })
    listLoginBlocks() {
        return this.loginBlocks.list();
    }

    /**
     * Lifts one block. Signing in is all a block stops, so an admin whose session predates it can
     * do this from the blocked address itself — the way out for an office behind one address.
     */
    @Post('login-blocks/lift')
    @HttpCode(200)
    @ApiBearerAuth()
    @UseGuards(AuthGuard, RolesGuard)
    @Roles(Role.ADMIN)
    @ApiResponse({ status: 200, description: 'The address may sign in again' })
    @ApiResponse({ status: 404, description: 'No block on that address' })
    liftLoginBlock(@Body() dto: LiftLoginBlockDto, @Request() req: AuthenticatedRequest) {
        if (!this.loginBlocks.lift(dto.address, req.user.username)) {
            throw new NotFoundException({ message: 'No sign-in block on that address', error: 'LOGIN_BLOCK_NOT_FOUND' });
        }
        return this.loginBlocks.list();
    }

    /**
     * Changing the password from inside the account, current password required.
     *
     * Guarded, and still asks for the old password: `AuthGuard` checks a signature and nothing else,
     * so a tab left open on a shared machine is enough to reach this. See `ChangePasswordDto`.
     */
    @Throttle({ default: { ttl: 60_000, limit: 5 } })
    @Post('change-password')
    @HttpCode(200)
    @ApiBearerAuth()
    @UseGuards(AuthGuard, RolesGuard)
    @Roles(Role.ADMIN)
    @ApiResponse({ status: 200, description: 'The password was changed and every session revoked' })
    @ApiResponse({ status: 400, description: 'The current password is wrong' })
    async changePassword(@Request() req: AuthenticatedRequest, @Body() changePasswordDto: ChangePasswordDto) {
        await this.passwords.change(req.user.sub, changePasswordDto.currentPassword, changePasswordDto.newPassword);
        return { message: 'Parola a fost schimbată. Autentifică-te din nou.' };
    }

    @Throttle({ default: { ttl: 60_000, limit: 20 } })
    @Post('refresh')
    @HttpCode(200)
    @ApiResponse({ status: 200, description: 'Token refreshed successfully' })
    @ApiResponse({ status: 401, description: 'Invalid refresh token' })
    async refresh(@Body() refreshTokenDTO: RefreshTokenDto, @Headers('user-agent') userAgent?: string) {
        return this.authService.refreshToken(refreshTokenDTO, userAgent);
    }

    @Get('me')
    @HttpCode(200)
    @ApiResponse({
        status: 200,
        description: 'Returns the authenticated user details',
    })
    @ApiResponse({ status: 401, description: 'Unauthorized' })
    @ApiBearerAuth()
    @UseGuards(AuthGuard, RolesGuard)
    @Roles(Role.ADMIN)
    async getProfile(@Request() req: AuthenticatedRequest) {
        return this.authService.getUserProfile(req.user.sub);
    }

    @Post('logout')
    @HttpCode(200)
    @ApiResponse({ status: 200, description: 'Refresh token revoked' })
    async logout(@Body() refreshTokenDTO: RefreshTokenDto) {
        // No guard: an access token may already have expired, and logging out has to work anyway.
        // The refresh token is the credential here, and revoking an unknown one is a no-op.
        return this.authService.logout(refreshTokenDTO.refreshToken);
    }

    @Post('logout-all')
    @HttpCode(200)
    @ApiBearerAuth()
    @UseGuards(AuthGuard, RolesGuard)
    @Roles(Role.ADMIN)
    @ApiResponse({ status: 200, description: 'Every session of this user revoked' })
    async logoutEverywhere(@Request() req: AuthenticatedRequest) {
        return this.authService.logoutEverywhere(req.user.sub);
    }

    /**
     * Closes one session of the caller's — terms §4.5: the family recognises a device in the list
     * and closes it „dacă nu e al tău". Only the caller's own; the next refresh from that device is
     * refused, and its access token lapses within fifteen minutes, as after any revocation.
     */
    @Delete('sessions/:id')
    @HttpCode(200)
    @ApiBearerAuth()
    @UseGuards(AuthGuard, RolesGuard)
    @Roles(Role.ADMIN)
    @ApiResponse({ status: 200, description: 'That session ended' })
    @ApiResponse({ status: 404, description: 'No such session among the caller’s own' })
    async closeSession(@Request() req: AuthenticatedRequest, @Param('id', ParseIntPipe) id: number) {
        return this.authService.closeSession(req.user.sub, id);
    }

    /**
     * The same list, with the caller's own session marked — terms §4.5: a list in which the family
     * recognises its devices. A `POST` because the refresh token that identifies "this one" travels
     * in a body, as it does on `logout`, never in a URL. Reads only the caller's own rows.
     */
    @Post('sessions')
    @HttpCode(200)
    @ApiBearerAuth()
    @UseGuards(AuthGuard, RolesGuard)
    @Roles(Role.ADMIN)
    @ApiResponse({ status: 200, description: 'Active sessions of the authenticated user, the current one marked' })
    async sessionsWithCurrent(@Request() req: AuthenticatedRequest, @Body() listSessionsDto: ListSessionsDto) {
        return this.authService.listSessions(req.user.sub, listSessionsDto.refreshToken);
    }
}
