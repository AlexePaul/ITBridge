import { IsBoolean, IsOptional } from 'class-validator';
import { ApiPropertyOptional } from '@nestjs/swagger';

export class IgnoreStatementLineDto {
    @ApiPropertyOptional({ example: false, description: 'Also set aside everything else from the same account, now and at later imports' })
    @IsOptional()
    @IsBoolean()
    wholeAccount?: boolean;
}
