import { Body, Controller, Get, HttpCode, Param, ParseIntPipe, Post, Put, Request, UseGuards } from '@nestjs/common';
import { ApiBearerAuth, ApiOperation, ApiTags } from '@nestjs/swagger';
import { Roles } from 'src/decorators/role.decorator';
import { Role } from 'src/enum/role.enum';
import { AuthGuard } from 'src/guards/auth.guard';
import { RolesGuard } from 'src/guards/role.guard';
import { actorFrom } from 'src/modules/audit/actor';
import type { AuthenticatedRequest } from 'src/types/authenticated-request';
import { PasteSmartBillClientsDto, SmartBillClientDto } from './dto/smartbillClient.dto';
import { SmartBillClientService } from './smartbill-client.service';

@ApiTags('invoices')
@ApiBearerAuth()
@Controller('smartbill-clients')
export class SmartBillClientController {
    constructor(private readonly clients: SmartBillClientService) {}

    @Get('missing')
    @UseGuards(AuthGuard, RolesGuard)
    @Roles(Role.ADMIN)
    @ApiOperation({ summary: 'Families to invoice that have no SmartBill client yet' })
    async missing() {
        return this.clients.missing();
    }

    @Post('refresh')
    @HttpCode(200)
    @UseGuards(AuthGuard, RolesGuard)
    @Roles(Role.ADMIN)
    @ApiOperation({ summary: 'Read the client list from SmartBill and link the families it settles' })
    async refresh(@Request() req: AuthenticatedRequest) {
        return this.clients.refresh(actorFrom(req));
    }

    @Post('paste')
    @HttpCode(200)
    @UseGuards(AuthGuard, RolesGuard)
    @Roles(Role.ADMIN)
    @ApiOperation({ summary: 'Link families to the clients in a table copied from SmartBill' })
    async paste(@Body() dto: PasteSmartBillClientsDto, @Request() req: AuthenticatedRequest) {
        return this.clients.paste(dto.text, actorFrom(req));
    }

    @Put(':parentId')
    @UseGuards(AuthGuard, RolesGuard)
    @Roles(Role.ADMIN)
    @ApiOperation({ summary: 'Say which SmartBill client a family is invoiced as' })
    async link(@Param('parentId', ParseIntPipe) parentId: number, @Body() dto: SmartBillClientDto, @Request() req: AuthenticatedRequest) {
        return this.clients.link(parentId, dto, actorFrom(req));
    }
}
