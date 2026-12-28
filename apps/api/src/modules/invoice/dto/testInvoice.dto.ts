import { ApiProperty } from '@nestjs/swagger';
import { IsInt, IsNumber, Max, Min } from 'class-validator';

/** One invoice for one family, to see the whole way of an invoice before the first real month. */
export class TestInvoiceDto {
    @ApiProperty({ example: 12 })
    @IsInt()
    parentId: number;

    @ApiProperty({ example: 87.5 })
    @IsNumber({ maxDecimalPlaces: 2 }, { message: 'Suma nu e un număr' })
    @Min(1, { message: 'Suma e de cel puțin 1 leu' })
    @Max(10000, { message: 'Suma e de cel mult 10.000 de lei' })
    amount: number;
}
