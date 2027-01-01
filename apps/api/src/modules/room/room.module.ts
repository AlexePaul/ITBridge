import { Module } from '@nestjs/common';
import { JwtModule } from '@nestjs/jwt';
import { EntitiesModule } from 'src/entities/entities.module';
import { AuthGuard } from 'src/guards/auth.guard';
import { RolesGuard } from 'src/guards/role.guard';
import { EnrollmentModule } from 'src/modules/enrollment/enrollment.module';
import { RoomController } from './room.controller';
import { RoomService } from './room.service';

@Module({
    // `EnrollmentModule` because a room's computers are the seats of its groups, and a seat gained is
    // offered to the waiting list through the one door every release goes through.
    imports: [EntitiesModule, JwtModule.register({}), EnrollmentModule],
    controllers: [RoomController],
    providers: [RoomService, AuthGuard, RolesGuard],
})
export class RoomModule {}
