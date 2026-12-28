import { ApiProperty, ApiPropertyOptional } from '@nestjs/swagger';
import { IsBoolean, IsOptional } from 'class-validator';

export class AutoInvoicingDto {
    @ApiProperty({ example: true, description: 'Issue the month’s invoices without a press, once every register is taken' })
    @IsBoolean()
    enabled: boolean;

    @ApiPropertyOptional({ example: false, description: 'Also the month already taught, when it still has invoices to issue' })
    @IsOptional()
    @IsBoolean()
    withTaughtMonth?: boolean;
}
