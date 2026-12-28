import { Body, Controller, Delete, Get, HttpCode, Param, ParseIntPipe, Post, Request, UseGuards } from '@nestjs/common';
import { ApiBearerAuth, ApiOperation, ApiResponse } from '@nestjs/swagger';
import { AuthGuard } from 'src/guards/auth.guard';
import { RolesGuard } from 'src/guards/role.guard';
import { Roles } from 'src/decorators/role.decorator';
import { Role } from 'src/enum/role.enum';
import type { AuthenticatedRequest } from 'src/types/authenticated-request';
import { ExportService } from './export.service';
import { ErasureService } from './erasure.service';
import { RetentionService } from './retention.service';
import { WithdrawFamilyDto } from './dto/withdrawFamily.dto';
import { RecordErasureRequestDto } from './dto/recordErasureRequest.dto';
import { actorFrom } from 'src/modules/audit/actor';

/**
 * The rights a family exercises over its own data — E07 S4.
 *
 * Separate from `ProfileController` on purpose: those endpoints are the school running its
 * business, these are a family exercising a right the law gives it. They have different audiences,
 * different reasons to exist, and — when the erasure half lands — very different consequences.
 */
@Controller('privacy')
export class PrivacyController {
    constructor(
        private readonly exportService: ExportService,
        private readonly erasureService: ErasureService,
        private readonly retentionService: RetentionService,
    ) {}

    /** Everything the school holds about one family, in one document — for a family that asks the office. */
    @Get('/export/:profileId')
    @UseGuards(AuthGuard, RolesGuard)
    @Roles(Role.ADMIN)
    @ApiBearerAuth()
    @ApiOperation({ summary: 'Exportul unei familii, cerut la birou' })
    @ApiResponse({ status: 200, description: "One family's whole record" })
    async exportFor(@Param('profileId', ParseIntPipe) profileId: number) {
        return this.exportService.forProfile(profileId);
    }

    /** The office's queue, oldest request first — the thirty-day clock, in order. */
    @Get('/erasure/pending')
    @UseGuards(AuthGuard, RolesGuard)
    @Roles(Role.ADMIN)
    @ApiBearerAuth()
    @ApiOperation({ summary: 'Familiile care au cerut ștergerea, cea mai veche cerere prima' })
    @ApiResponse({ status: 200, description: 'Families waiting' })
    async pendingErasures() {
        return this.erasureService.pending();
    }

    /** The office writes down a request the family made by phone, by email or at the desk — terms §17. */
    @Post('/erasure/:profileId/request')
    @UseGuards(AuthGuard, RolesGuard)
    @Roles(Role.ADMIN)
    @ApiBearerAuth()
    @ApiOperation({ summary: 'Consemnează o cerere de ștergere primită de birou' })
    @ApiResponse({ status: 201, description: 'The request is on file' })
    @ApiResponse({ status: 409, description: 'ALREADY_ERASED' })
    async recordErasureRequest(
        @Param('profileId', ParseIntPipe) profileId: number,
        @Body() dto: RecordErasureRequestDto,
        @Request() req: AuthenticatedRequest,
    ) {
        return this.erasureService.request(profileId, actorFrom(req), dto.via);
    }

    /** The family told the office it changed its mind. */
    @Delete('/erasure/:profileId/request')
    @UseGuards(AuthGuard, RolesGuard)
    @Roles(Role.ADMIN)
    @HttpCode(204)
    @ApiBearerAuth()
    @ApiOperation({ summary: 'Retrage, prin birou, cererea de ștergere a familiei' })
    @ApiResponse({ status: 204, description: 'The request is withdrawn' })
    async withdrawErasureForFamily(@Param('profileId', ParseIntPipe) profileId: number, @Request() req: AuthenticatedRequest) {
        await this.erasureService.withdrawRequest(profileId, actorFrom(req));
    }

    /**
     * Carries the erasure out. ADMIN only, and deliberately not something the family can trigger.
     *
     * Declared after `/erasure/pending`, because Nest matches in declaration order and
     * `ParseIntPipe` answers 400 for the word — the same trap `ProjectController` and
     * `LeadController` document.
     */
    @Post('/erasure/:profileId')
    @UseGuards(AuthGuard, RolesGuard)
    @Roles(Role.ADMIN)
    @ApiBearerAuth()
    @ApiOperation({
        summary: 'Șterge datele familiei, păstrând facturile',
        description:
            'Copiii, înscrierile, prezențele, proiectele, lead-urile, reducerile și mesajele dispar. Rândul familiei rămâne golit, fiindcă facturile atârnă de el și evidența contabilă se păstrează.',
    })
    @ApiResponse({ status: 201, description: 'What was removed and what was kept' })
    @ApiResponse({ status: 409, description: 'ALREADY_ERASED, NO_ERASURE_REQUEST or FAMILY_HAS_FISCAL_WORK' })
    async erase(@Param('profileId', ParseIntPipe) profileId: number, @Request() req: AuthenticatedRequest) {
        return this.erasureService.erase(profileId, actorFrom(req));
    }

    /**
     * The withdrawn families, soonest due first, with the terms they are counted by — E22/S3.
     *
     * The office reads it and presses nothing: the nightly pass erases each family on its day. The
     * list is there so that what goes, and why a family whose day has come is still on file, can be
     * seen rather than trusted.
     */
    @Get('/retention')
    @UseGuards(AuthGuard, RolesGuard)
    @Roles(Role.ADMIN)
    @ApiBearerAuth()
    @ApiOperation({ summary: 'Familiile retrase, ziua în care se șterg și ce le mai ține' })
    @ApiResponse({ status: 200, description: 'The retention schedule and its terms' })
    async retention() {
        return this.retentionService.overview();
    }

    /** One family's row — `null` while it is not withdrawn — for the family page. */
    @Get('/retention/:profileId')
    @UseGuards(AuthGuard, RolesGuard)
    @Roles(Role.ADMIN)
    @ApiBearerAuth()
    @ApiOperation({ summary: 'Retragerea unei familii și ziua în care i se șterg datele' })
    @ApiResponse({ status: 200, description: 'The family row, or null, with the terms' })
    async familyRetention(@Param('profileId', ParseIntPipe) profileId: number) {
        return this.retentionService.forFamily(profileId);
    }

    /**
     * Records that the family left — E04/S5. Refused while a child is still enrolled or waiting:
     * those end through their own doors, which carry the consequences this one would skip.
     */
    @Post('/retention/:profileId')
    @HttpCode(200)
    @UseGuards(AuthGuard, RolesGuard)
    @Roles(Role.ADMIN)
    @ApiBearerAuth()
    @ApiOperation({ summary: 'Consemnează retragerea familiei, cu ziua ei' })
    @ApiResponse({ status: 200, description: 'The family row with the day its data goes' })
    @ApiResponse({ status: 409, description: 'FAMILY_HAS_ENROLMENTS_IN_FORCE, FAMILY_ON_WAITLIST or ALREADY_ERASED' })
    async withdraw(@Param('profileId', ParseIntPipe) profileId: number, @Body() dto: WithdrawFamilyDto, @Request() req: AuthenticatedRequest) {
        return this.retentionService.withdraw(profileId, dto.withdrawnOn, actorFrom(req));
    }

    /** Takes a withdrawal back: the family came back, or it was never gone. */
    @Delete('/retention/:profileId')
    @HttpCode(204)
    @UseGuards(AuthGuard, RolesGuard)
    @Roles(Role.ADMIN)
    @ApiBearerAuth()
    @ApiOperation({ summary: 'Anulează retragerea familiei' })
    @ApiResponse({ status: 204, description: 'The withdrawal is taken back' })
    async reinstate(@Param('profileId', ParseIntPipe) profileId: number, @Request() req: AuthenticatedRequest) {
        await this.retentionService.reinstate(profileId, actorFrom(req));
    }
}
