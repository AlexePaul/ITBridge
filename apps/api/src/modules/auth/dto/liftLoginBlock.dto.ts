import { ApiProperty } from '@nestjs/swagger';
import { IsString, Length } from 'class-validator';

/** The address as `GET /auth/login-blocks` listed it. In a body: an IPv6 /64 has a slash in it. */
export class LiftLoginBlockDto {
    @ApiProperty({ example: '203.0.113.7' })
    @IsString()
    @Length(1, 64)
    address: string;
}
