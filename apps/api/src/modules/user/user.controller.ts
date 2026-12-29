import { Body, Controller, Delete, Get, HttpCode, Param, ParseIntPipe, Post, Put, Request, UseGuards } from '@nestjs/common';
import { ApiBearerAuth, ApiOperation, ApiResponse } from '@nestjs/swagger';
import { AdminOnly, Roles } from 'src/decorators/role.decorator';
import { Role } from 'src/enum/role.enum';
import { AuthGuard } from 'src/guards/auth.guard';
import { RolesGuard } from 'src/guards/role.guard';
import { actorFrom } from 'src/modules/audit/actor';
import type { AuthenticatedRequest } from 'src/types/authenticated-request';
import { CreateTeacherDto } from './dto/createTeacher.dto';
import { UpdateAccountDto } from './dto/updateAccount.dto';
import { UserService } from './user.service';

/** The accounts. Read by everybody signed in, who picks a teacher for a group; written by an admin. */
@Controller('users')
@ApiBearerAuth()
export class UserController {
    constructor(private readonly users: UserService) {}

    @Get()
    @UseGuards(AuthGuard, RolesGuard)
    @Roles(Role.ADMIN)
    @ApiOperation({ summary: 'Every account, for the lists that say who teaches' })
    async list() {
        return this.users.list();
    }

    @Post()
    @UseGuards(AuthGuard, RolesGuard)
    @Roles(Role.ADMIN)
    @AdminOnly()
    @ApiOperation({ summary: 'Open an account for a teacher' })
    @ApiResponse({ status: 409, description: 'USERNAME_TAKEN' })
    async create(@Body() dto: CreateTeacherDto, @Request() req: AuthenticatedRequest) {
        return this.users.createTeacher(dto, actorFrom(req));
    }

    @Put(':id')
    @UseGuards(AuthGuard, RolesGuard)
    @Roles(Role.ADMIN)
    @AdminOnly()
    @ApiOperation({ summary: "Rename an account, or set a teacher's new password" })
    @ApiResponse({ status: 409, description: 'ACCOUNT_IS_ADMIN: an admin changes the password from inside the account' })
    async update(@Param('id', ParseIntPipe) id: number, @Body() dto: UpdateAccountDto, @Request() req: AuthenticatedRequest) {
        return this.users.update(id, dto, actorFrom(req));
    }

    @Delete(':id')
    @HttpCode(204)
    @UseGuards(AuthGuard, RolesGuard)
    @Roles(Role.ADMIN)
    @AdminOnly()
    @ApiOperation({ summary: "Close a teacher's account; the groups stay, with nobody assigned" })
    @ApiResponse({ status: 409, description: 'ACCOUNT_IS_ADMIN' })
    async remove(@Param('id', ParseIntPipe) id: number, @Request() req: AuthenticatedRequest): Promise<void> {
        await this.users.remove(id, actorFrom(req));
    }
}
