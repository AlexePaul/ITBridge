import { ApiProperty } from '@nestjs/swagger';
import { Type } from 'class-transformer';
import { IsString, IsUrl, Length, ValidateNested } from 'class-validator';

/** The push services of the browsers. The server posts to this address, so it takes no other. */
const PUSH_HOSTS = [/^fcm\.googleapis\.com$/, /\.push\.services\.mozilla\.com$/, /\.push\.apple\.com$/, /\.notify\.windows\.com$/];

class PushKeysDto {
    @ApiProperty()
    @IsString()
    @Length(1, 255)
    p256dh: string;

    @ApiProperty()
    @IsString()
    @Length(1, 255)
    auth: string;
}

/** The browser's `PushSubscription.toJSON()` without `expirationTime`, which the client leaves out. */
export class SubscribePushDto {
    @ApiProperty()
    @IsUrl({ protocols: ['https'], require_protocol: true, host_whitelist: PUSH_HOSTS })
    @Length(1, 2000)
    endpoint: string;

    @ApiProperty({ type: PushKeysDto })
    @ValidateNested()
    @Type(() => PushKeysDto)
    keys: PushKeysDto;
}

export class UnsubscribePushDto {
    @ApiProperty()
    @IsString()
    @Length(1, 2000)
    endpoint: string;
}
