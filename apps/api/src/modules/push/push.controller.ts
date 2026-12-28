import { Body, Controller, Get, HttpCode, Post, Request, UseGuards } from '@nestjs/common';
import { ApiBearerAuth, ApiOperation } from '@nestjs/swagger';
import { AuthGuard } from 'src/guards/auth.guard';
import { RolesGuard } from 'src/guards/role.guard';
import { Roles } from 'src/decorators/role.decorator';
import { Role } from 'src/enum/role.enum';
import type { AuthenticatedRequest } from 'src/types/authenticated-request';
import { PushService } from './push.service';
import { SubscribePushDto, UnsubscribePushDto } from './dto/pushSubscription.dto';

/** Turning a browser's notifications on and off. Office only: nobody else is sent any. */
@Controller('push')
@ApiBearerAuth()
export class PushController {
    constructor(private readonly push: PushService) {}

    @Get('key')
    @UseGuards(AuthGuard, RolesGuard)
    @Roles(Role.ADMIN)
    @ApiOperation({ summary: 'The public key a browser subscribes with' })
    key(): { publicKey: string } {
        return { publicKey: this.push.publicKey() };
    }

    @Post('subscribe')
    @HttpCode(204)
    @UseGuards(AuthGuard, RolesGuard)
    @Roles(Role.ADMIN)
    @ApiOperation({ summary: 'Remember this browser and send it a first notification' })
    async subscribe(@Body() dto: SubscribePushDto, @Request() req: AuthenticatedRequest): Promise<void> {
        await this.push.subscribe(req.user.sub, dto);
    }

    // A POST with a body, not a DELETE with the endpoint in the path: it is an address to keep out of logs.
    @Post('unsubscribe')
    @HttpCode(204)
    @UseGuards(AuthGuard, RolesGuard)
    @Roles(Role.ADMIN)
    @ApiOperation({ summary: 'Forget this browser' })
    async unsubscribe(@Body() dto: UnsubscribePushDto, @Request() req: AuthenticatedRequest): Promise<void> {
        await this.push.unsubscribe(req.user.sub, dto.endpoint);
    }
}
