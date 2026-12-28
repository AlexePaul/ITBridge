import { Module } from '@nestjs/common';
import { AuthService } from './auth.service';
import { AuthController } from './auth.controller';
import { JwtModule } from '@nestjs/jwt';
import { AuthGuard } from 'src/guards/auth.guard';
import { SessionService } from './session.service';
import { PasswordService } from './password.service';
import { LoginBlockService } from './login-block.service';
import { EntitiesModule } from 'src/entities/entities.module';

@Module({
    imports: [EntitiesModule, JwtModule.register({})],
    providers: [AuthService, LoginBlockService, SessionService, PasswordService, AuthGuard],
    controllers: [AuthController],
})
export class AuthModule {}
