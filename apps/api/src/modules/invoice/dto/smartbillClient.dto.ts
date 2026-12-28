import { IsString, Length, MaxLength } from 'class-validator';
import { Trim } from 'src/common/trim';

export class SmartBillClientDto {
    @Trim()
    @IsString()
    @Length(1, 200, { message: 'Scrie numele clientului, exact ca în SmartBill.' })
    name: string;

    @Trim()
    @IsString()
    @Length(1, 255, { message: 'Scrie adresa clientului, ca în SmartBill.' })
    address: string;

    @Trim()
    @IsString()
    @Length(1, 100, { message: 'Scrie localitatea. Pentru București, sectorul.' })
    city: string;

    @Trim()
    @IsString()
    @Length(1, 100, { message: 'Scrie județul.' })
    county: string;
}

export class PasteSmartBillClientsDto {
    @IsString()
    @MaxLength(400_000, { message: 'Textul e prea lung. Lipește doar tabelul cu clienți.' })
    text: string;
}
