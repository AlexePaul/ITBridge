import { Module } from '@nestjs/common';
import { JwtModule } from '@nestjs/jwt';
import { EntitiesModule } from 'src/entities/entities.module';
import { AuthGuard } from 'src/guards/auth.guard';
import { RolesGuard } from 'src/guards/role.guard';
import { AuditModule } from 'src/modules/audit/audit.module';
import { UserController } from './user.controller';
import { UserService } from './user.service';

@Module({
    imports: [EntitiesModule, JwtModule.register({}), AuditModule],
    controllers: [UserController],
    providers: [UserService, AuthGuard, RolesGuard],
})
export class UserModule {}
