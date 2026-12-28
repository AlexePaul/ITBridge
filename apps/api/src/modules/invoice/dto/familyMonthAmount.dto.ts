import { ApiProperty } from '@nestjs/swagger';
import { Type } from 'class-transformer';
import { IsInt, IsNumber, Matches, Max, Min } from 'class-validator';

/** „Altă sumă" for one family, on one month. It replaces the calculated amount whole. */
export class FamilyMonthAmountDto {
    @ApiProperty({ example: '2027-01', description: 'The teaching month' })
    @Matches(/^\d{4}-(0[1-9]|1[0-2])$/, { message: 'Luna se scrie AAAA-LL, de exemplu 2027-01' })
    monthIssued: string;

    @ApiProperty({ example: 7 })
    @Type(() => Number)
    @IsInt({ message: 'Familia aleasă nu e validă' })
    parentId: number;

    @ApiProperty({ example: 300, minimum: 0, description: 'What the invoice says. Zero means nothing to pay this month.' })
    @Type(() => Number)
    @IsNumber({ maxDecimalPlaces: 2 }, { message: 'Suma are cel mult două zecimale' })
    @Min(0, { message: 'Suma nu poate fi negativă' })
    @Max(100000, { message: 'Suma e prea mare' })
    amount: number;
}
