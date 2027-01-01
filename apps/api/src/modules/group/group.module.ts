import { Module } from '@nestjs/common';
import { GroupController } from './group.controller';
import { GroupService } from './group.service';
import { EntitiesModule } from 'src/entities/entities.module';
import { JwtModule } from '@nestjs/jwt';
import { AuthGuard } from 'src/guards/auth.guard';
import { RolesGuard } from 'src/guards/role.guard';
import { EnrollmentModule } from 'src/modules/enrollment/enrollment.module';
import { ClassSessionModule } from 'src/modules/class-session/class-session.module';

@Module({
    // `EntitiesModule` rather than a `forFeature` of its own: the service now needs `Room` as well
    // as `Group`, and that module already re-exports every repository. `EnrollmentModule` because a
    // move to a room with more computers is seats freed, and the waiting list hears of them through the one door every
    // release goes through. `ClassSessionModule` because a group moved to another day takes its
    // coming classes with it.
    imports: [EntitiesModule, JwtModule.register({}), EnrollmentModule, ClassSessionModule],
    controllers: [GroupController],
    providers: [GroupService, AuthGuard, RolesGuard],
})
export class GroupModule {}
