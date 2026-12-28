import { Module } from '@nestjs/common';
import { JwtModule } from '@nestjs/jwt';
import { EntitiesModule } from 'src/entities/entities.module';
import { AuthGuard } from 'src/guards/auth.guard';
import { RolesGuard } from 'src/guards/role.guard';
import { PushController } from './push.controller';
import { PushService } from './push.service';

/** A channel, like `MailModule`: it knows nothing about registers or invoices. */
@Module({
    imports: [EntitiesModule, JwtModule.register({})],
    controllers: [PushController],
    providers: [PushService, AuthGuard, RolesGuard],
    exports: [PushService],
})
export class PushModule {}
