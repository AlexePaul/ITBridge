import { Body, Controller, Delete, Get, HttpCode, Param, ParseIntPipe, Post, Put, Query, Request, UseGuards } from '@nestjs/common';
import { ApiBearerAuth, ApiOperation, ApiResponse } from '@nestjs/swagger';
import { AuthGuard } from 'src/guards/auth.guard';
import { RolesGuard } from 'src/guards/role.guard';
import { Roles } from 'src/decorators/role.decorator';
import { Role } from 'src/enum/role.enum';
import { ClassSessionService } from './class-session.service';
import { NonTeachingPeriodService } from './non-teaching-period.service';
import { ClassAnnouncementService } from './class-announcement.service';
import { RescheduleService } from './reschedule.service';
import { CancelClassSessionDto } from './dto/cancelClassSession.dto';
import { RescheduleClassSessionDto } from './dto/rescheduleClassSession.dto';
import { RescheduleWindowsDto } from './dto/rescheduleWindows.dto';
import { SetSubstituteDto } from './dto/setSubstitute.dto';
import { SetVacationDto } from './dto/setVacation.dto';
import { MoveClassSessionDto } from './dto/moveClassSession.dto';
import { CreateNonTeachingPeriodDto } from './dto/nonTeachingPeriod.dto';
import { NonTeachingImpactQueryDto } from './dto/nonTeachingImpactQuery.dto';
import { FilterClassSessionDto } from './dto/filterClassSession.dto';
import { GenerateClassSessionsDto } from './dto/generateClassSessions.dto';
import { UnmarkedClassSessionsDto } from './dto/unmarkedClassSessions.dto';

@Controller('class-sessions')
export class ClassSessionController {
    constructor(
        private readonly classSessionService: ClassSessionService,
        private readonly nonTeachingPeriodService: NonTeachingPeriodService,
        private readonly rescheduleService: RescheduleService,
        private readonly announcements: ClassAnnouncementService,
    ) {}

    @Post('generate')
    @ApiBearerAuth()
    @UseGuards(AuthGuard, RolesGuard)
    @Roles(Role.ADMIN)
    @ApiOperation({
        summary: 'Write the next weeks of timetable from the group schedule',
        description:
            'Idempotent: a session that already exists for a group on a day is left untouched, whatever its status, so re-running never resurrects a cancelled class. ' +
            'Obeys the school calendar (E12/S2): weeks falling in a non-teaching period are skipped and counted in `skipped`, per location.',
    })
    @ApiResponse({ status: 201, description: 'Sessions generated; the response says how many were created and how many were already there' })
    @ApiResponse({ status: 404, description: 'Group not found' })
    @ApiResponse({ status: 409, description: 'The group is inactive' })
    async generateSessions(@Body() generateClassSessionsDto: GenerateClassSessionsDto) {
        return this.classSessionService.generateSessions(generateClassSessionsDto);
    }

    /**
     * Readable by any authenticated user, but not the same rows for everyone: an admin gets the
     * whole school's timetable, a parent gets only the groups their own children are in. The
     * narrowing is in the service, off `req.user`, which is the only place identity may come from —
     * a group id in the query string is a request, not a claim.
     *
     * No `@Roles`, therefore, and no 403 for a parent asking about somebody else's group: the
     * answer is an empty list, because the rows are simply not theirs to see. `hasAttendance` stays
     * a boolean about the class, never about a named child.
     */
    /**
     * The days the school does not teach — E12/S2.
     *
     * Declared above the parameter routes: Nest matches in declaration order, and a literal placed
     * after `:id` would be parsed as an id.
     */
    @Get('non-teaching')
    @UseGuards(AuthGuard, RolesGuard)
    @Roles(Role.ADMIN)
    @ApiBearerAuth()
    @ApiOperation({ summary: 'Vacanțele și zilele libere, în ordine cronologică' })
    @ApiResponse({ status: 200, description: 'Every non-teaching period, soonest first' })
    async nonTeachingPeriods() {
        return this.nonTeachingPeriodService.findAll();
    }

    @Get('non-teaching/impact')
    @UseGuards(AuthGuard, RolesGuard)
    @Roles(Role.ADMIN)
    @ApiBearerAuth()
    @ApiOperation({
        summary: 'Ce ar anula un interval, înainte să fie adăugat',
        description: 'Plasa de siguranță a ecranului: o dată tastată greșit se vede ca „grupa de luni pierde 8 ședințe", nu ca un gol descoperit în ianuarie.',
    })
    @ApiResponse({ status: 200, description: 'Scheduled sessions the period would cancel, grouped' })
    async nonTeachingImpact(@Query() query: NonTeachingImpactQueryDto) {
        return this.nonTeachingPeriodService.impactOf({ startDate: query.startDate, endDate: query.endDate, locationId: query.locationId ?? null });
    }

    @Post('non-teaching')
    @UseGuards(AuthGuard, RolesGuard)
    @Roles(Role.ADMIN)
    @ApiBearerAuth()
    @ApiOperation({
        summary: 'Adaugă un interval fără curs și anulează ședințele din el',
        description: 'Anulează, nu șterge: o ședință care era în orar și nu s-a ținut e un fapt despre trimestru.',
    })
    @ApiResponse({ status: 201, description: 'Period added, with how many sessions it cancelled' })
    @ApiResponse({ status: 409, description: 'PERIOD_OVERLAPS' })
    async createNonTeachingPeriod(@Body() dto: CreateNonTeachingPeriodDto) {
        return this.nonTeachingPeriodService.create(dto);
    }

    @Delete('non-teaching/:id')
    @HttpCode(200)
    @UseGuards(AuthGuard, RolesGuard)
    @Roles(Role.ADMIN)
    @ApiBearerAuth()
    @ApiOperation({
        summary: 'Șterge un interval',
        description: 'Orele viitoare anulate de el revin în orar, iar cele care nu fuseseră scrise se scriu acum.',
    })
    @ApiResponse({ status: 200, description: 'Removed' })
    async removeNonTeachingPeriod(@Param('id', ParseIntPipe) id: number) {
        return this.classSessionService.removeNonTeachingPeriod(id);
    }

    @Get()
    @ApiBearerAuth()
    @UseGuards(AuthGuard, RolesGuard)
    @Roles(Role.ADMIN)
    @ApiOperation({
        summary: 'The timetable, filtered',
        description:
            'ADMIN sees every group. PARENT sees only sessions of groups their own children belong to; anything else is absent from the list rather than refused.',
    })
    @ApiResponse({ status: 200, description: 'Sessions retrieved successfully' })
    @ApiResponse({ status: 400, description: 'The interval is reversed, or a date is not a real day' })
    async getSessions(@Query() filters: FilterClassSessionDto) {
        return this.classSessionService.findSessions(filters);
    }

    /**
     * ADMIN, unlike the list above, and deliberately so. "Which classes did nobody take the register
     * for" is an operations report about staff, not timetable information a parent needs; the daily
     * reminder built on it goes to the school office for the same reason.
     *
     * Nothing shadows this route today, because there is no `GET /class-sessions/:id`. If one is
     * ever added it has to be declared *after* this handler, or `unmarked` arrives at `ParseIntPipe`.
     */
    @Get('unmarked')
    @ApiBearerAuth()
    @UseGuards(AuthGuard, RolesGuard)
    @Roles(Role.ADMIN)
    @ApiOperation({
        summary: 'Scheduled sessions in the interval with no attendance recorded',
        description: 'Cancelled and already-held sessions are excluded. Both ends of the interval are inclusive.',
    })
    @ApiResponse({ status: 200, description: 'Unmarked sessions retrieved successfully' })
    @ApiResponse({ status: 400, description: 'The interval is reversed, or a date is not a real day' })
    async getUnmarkedSessions(@Query() range: UnmarkedClassSessionsDto) {
        return this.classSessionService.findUnmarkedSessions(range);
    }

    /**
     * Recovering a class that cannot be held — E12/S9. Both routes are keyed on the group and the
     * day rather than on a session id, because the class may not be a row: a holiday written into
     * the calendar before generation leaves nothing behind to name. Declared before the `:id`
     * routes for the reason `unmarked` is.
     */
    @Get('reschedule-windows')
    @ApiBearerAuth()
    @UseGuards(AuthGuard, RolesGuard)
    @Roles(Role.ADMIN)
    @ApiOperation({
        summary: 'Ferestrele libere din săptămâna unei ore care nu se poate ține',
        description:
            'Pentru grupa și ziua date: starea orei (programată, anulată sau negenerată), de ce nu s-ar putea recupera, și fiecare interval liber din aceeași săptămână — ' +
            'pe orele la care predă locația, în sălile ei, fără zilele din calendar și fără intervalele deja începute. „Liber" înseamnă sala: platforma nu are profesori.',
    })
    @ApiResponse({ status: 200, description: 'The week, the class as it stands, and the free slots' })
    @ApiResponse({ status: 404, description: 'Group not found' })
    async rescheduleWindows(@Query() query: RescheduleWindowsDto) {
        return this.rescheduleService.windowsFor(query);
    }

    @Post('reschedule')
    @HttpCode(200)
    @ApiBearerAuth()
    @UseGuards(AuthGuard, RolesGuard)
    @Roles(Role.ADMIN)
    @ApiOperation({
        summary: 'Recuperează o oră care nu se poate ține: toată grupa, în alt interval din aceeași săptămână',
        description:
            'Un singur act, din oricare stare de pornire: o ședință programată se editează, una anulată se editează și se pune la loc, una negenerată se scrie pe ziua-țintă. ' +
            'Săptămâna rămâne cu un singur rând pentru grupă, iar familiile primesc un singur mesaj — cel de mutare. Refuză altă săptămână (ar schimba luna facturată), ' +
            'zilele din calendar, zilele în care grupa are deja oră și sălile ocupate.',
    })
    @ApiResponse({ status: 200, description: 'The class, where it now is' })
    @ApiResponse({ status: 400, description: 'MOVE_CHANGES_NOTHING or SESSION_ENDS_BEFORE_IT_STARTS' })
    @ApiResponse({ status: 404, description: 'No such group or room, or CLASS_SESSION_NOT_FOUND — the group has no class on that day' })
    @ApiResponse({
        status: 409,
        description:
            'CLASS_SESSION_HAS_ATTENDANCE, GROUP_ALREADY_HAS_SESSION_THAT_WEEK, RESCHEDULE_OUT_OF_WEEK, MOVED_ONTO_NON_TEACHING_DAY, GROUP_ALREADY_HAS_SESSION_THAT_DAY, ROOM_BUSY_AT_THAT_TIME or ROOM_TOO_SMALL',
    })
    async rescheduleSession(@Body() dto: RescheduleClassSessionDto) {
        return this.rescheduleService.reschedule(dto);
    }

    @Put(':id/move')
    @UseGuards(AuthGuard, RolesGuard)
    @Roles(Role.ADMIN)
    @ApiBearerAuth()
    @ApiOperation({
        summary: 'Mută o ședință: altă zi, altă oră, altă sală',
        description:
            'O editare a rândului, nu un rând nou: nu există stare de „mutată", catalogul rămâne atașat, iar nota păstrează de unde a plecat. ' +
            'Refuză ședințele anulate și pe cele deja ținute, zilele din calendarul școlar, zilele în care grupa are deja oră și sălile ocupate la ora aia.',
    })
    @ApiResponse({ status: 200, description: 'Session moved' })
    @ApiResponse({ status: 400, description: 'MOVE_CHANGES_NOTHING or SESSION_ENDS_BEFORE_IT_STARTS' })
    @ApiResponse({ status: 404, description: 'No such session or room' })
    @ApiResponse({
        status: 409,
        description:
            'CLASS_SESSION_CANCELLED, CLASS_SESSION_HAS_ATTENDANCE, MOVED_ONTO_NON_TEACHING_DAY, GROUP_ALREADY_HAS_SESSION_THAT_DAY, ROOM_BUSY_AT_THAT_TIME or ROOM_TOO_SMALL',
    })
    async moveSession(@Param('id', ParseIntPipe) id: number, @Body() moveClassSessionDto: MoveClassSessionDto) {
        return this.classSessionService.moveSession(id, moveClassSessionDto);
    }

    @Put(':id/cancel')
    @ApiBearerAuth()
    @UseGuards(AuthGuard, RolesGuard)
    @Roles(Role.ADMIN)
    @ApiOperation({ summary: 'Call off one class, with the reason' })
    @ApiResponse({ status: 200, description: 'Session cancelled' })
    @ApiResponse({ status: 404, description: 'Class session not found' })
    @ApiResponse({ status: 409, description: 'Already cancelled, or attendance has already been recorded for it' })
    async cancelSession(@Param('id', ParseIntPipe) id: number, @Body() cancelClassSessionDto: CancelClassSessionDto) {
        return this.classSessionService.cancelSession(id, cancelClassSessionDto);
    }

    @Get(':id/announcement')
    @ApiBearerAuth()
    @UseGuards(AuthGuard, RolesGuard)
    @Roles(Role.ADMIN)
    @ApiOperation({ summary: 'The families told about the last change to a class, each with its words, those without an email first' })
    @ApiResponse({ status: 200, description: 'Empty when nothing was ever announced about the class' })
    async announcement(@Param('id', ParseIntPipe) id: number) {
        return this.announcements.latestFor(id);
    }

    @Put(':id/teacher')
    @ApiBearerAuth()
    @UseGuards(AuthGuard, RolesGuard)
    @Roles(Role.ADMIN)
    @ApiOperation({ summary: "Somebody else takes this one class; null gives it back to the group's teacher" })
    @ApiResponse({ status: 200, description: 'Session updated' })
    @ApiResponse({ status: 404, description: 'Class session not found, or TEACHER_NOT_FOUND' })
    async setSubstitute(@Param('id', ParseIntPipe) id: number, @Body() dto: SetSubstituteDto) {
        return this.classSessionService.setSubstitute(id, dto);
    }

    @Put(':id/vacation')
    @ApiBearerAuth()
    @UseGuards(AuthGuard, RolesGuard)
    @Roles(Role.ADMIN)
    @ApiOperation({
        summary: 'Marchează o ședință ca ținută în vacanță, sau scoate bifa',
        description:
            'Un fapt despre oră, pus de cine face catalogul — E12/S8. Nu trimite nimic familiilor. Ce înseamnă pentru bani e E15/S9: o ședință bifată se facturează doar copiilor marcați prezenți. ' +
            'Refuză ședințele anulate și lunile deja facturate.',
    })
    @ApiResponse({ status: 200, description: 'Session updated' })
    @ApiResponse({ status: 404, description: 'Class session not found' })
    @ApiResponse({ status: 409, description: 'CLASS_SESSION_CANCELLED or MONTH_ALREADY_INVOICED' })
    async setVacation(@Param('id', ParseIntPipe) id: number, @Body() dto: SetVacationDto) {
        return this.classSessionService.setVacation(id, dto);
    }

    @Put(':id/reinstate')
    @ApiBearerAuth()
    @UseGuards(AuthGuard, RolesGuard)
    @Roles(Role.ADMIN)
    @ApiOperation({
        summary: 'Put back a class that was called off',
        description:
            'For the cancellation made by mistake, or the class taught anyway. Without it the mistake is a dead end: attendance refuses a cancelled session, and generation is idempotent so it never resurrects one. The session returns to `scheduled`, not `held` — reinstating says the class exists again, not that anyone has confirmed it happened.',
    })
    @ApiResponse({ status: 200, description: 'Session reinstated' })
    @ApiResponse({ status: 404, description: 'Class session not found' })
    @ApiResponse({ status: 409, description: 'The session is not cancelled' })
    async reinstateSession(@Param('id', ParseIntPipe) id: number) {
        return this.classSessionService.reinstateSession(id);
    }
}
