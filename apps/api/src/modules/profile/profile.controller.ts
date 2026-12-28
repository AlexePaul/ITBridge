import { Body, Controller, Get, Param, Post, Put, Query, UseGuards, Request, Delete, HttpCode, ParseIntPipe } from '@nestjs/common';
import { ProfileService } from './profile.service';
import { AuthGuard } from 'src/guards/auth.guard';
import { ApiBearerAuth, ApiResponse } from '@nestjs/swagger';
import { CreateProfileDto } from './dto/createProfile.dto';
import { FilterProfileDto } from './dto/filterProfile.dto';
import { UpdateProfileDto } from './dto/updateProfile.dto';
import type { AuthenticatedRequest } from 'src/types/authenticated-request';
import { actorFrom } from 'src/modules/audit/actor';
import { RolesGuard } from 'src/guards/role.guard';
import { Roles } from 'src/decorators/role.decorator';
import { Role } from 'src/enum/role.enum';

@Controller('profiles')
export class ProfileController {
    constructor(private readonly profileService: ProfileService) {}

    @Post('')
    @UseGuards(AuthGuard, RolesGuard)
    @Roles(Role.ADMIN)
    @ApiBearerAuth()
    @ApiResponse({ status: 201, description: 'Profile created successfully' })
    @ApiResponse({ status: 401, description: 'Unauthorized' })
    @ApiResponse({ status: 403, description: 'Forbidden' })
    async createProfile(@Request() req: AuthenticatedRequest, @Body() createProfileDto: CreateProfileDto) {
        return this.profileService.createProfile(createProfileDto, actorFrom(req));
    }

    @Get('')
    @UseGuards(AuthGuard, RolesGuard)
    @Roles(Role.ADMIN)
    @ApiBearerAuth()
    @ApiResponse({ status: 200, description: 'Profiles retrieved successfully' })
    @ApiResponse({ status: 401, description: 'Unauthorized' })
    @ApiResponse({ status: 403, description: 'Forbidden' })
    async findProfiles(@Request() req: AuthenticatedRequest, @Query() filters: FilterProfileDto) {
        return this.profileService.findProfiles(filters);
    }

    @Put('/:profileId')
    @UseGuards(AuthGuard, RolesGuard)
    @Roles(Role.ADMIN)
    @ApiBearerAuth()
    @ApiResponse({ status: 200, description: 'Profile updated successfully' })
    @ApiResponse({ status: 401, description: 'Unauthorized' })
    @ApiResponse({ status: 403, description: 'Forbidden' })
    async updateProfile(@Request() req: AuthenticatedRequest, @Body() updateProfileDto: UpdateProfileDto, @Param('profileId', ParseIntPipe) profileId: number) {
        return this.profileService.updateProfile(updateProfileDto, profileId, actorFrom(req));
    }

    @Delete('/:profileId')
    @UseGuards(AuthGuard, RolesGuard)
    @Roles(Role.ADMIN)
    @ApiBearerAuth()
    @HttpCode(204)
    @ApiResponse({ status: 204, description: 'Profile deleted successfully' })
    @ApiResponse({ status: 401, description: 'Unauthorized' })
    @ApiResponse({ status: 403, description: 'Forbidden' })
    async deleteProfile(@Request() req: AuthenticatedRequest, @Param('profileId', ParseIntPipe) profileId: number) {
        return this.profileService.deleteProfile(profileId, actorFrom(req));
    }
}
