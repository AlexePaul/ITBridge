import { ApiProperty } from '@nestjs/swagger';
import { IsOptional, IsString, Length, Matches, MinLength } from 'class-validator';
import { EmptyToUndefined } from 'src/common/empty-to-undefined';
import { MIN_PASSWORD_LENGTH } from 'src/modules/auth/password.service';

export class UpdateAccountDto {
    @ApiProperty({ required: false, example: 'Ana' })
    @EmptyToUndefined()
    @IsOptional()
    @IsString()
    @Length(1, 60, { message: 'Scrie numele, de cel mult 60 de caractere' })
    name?: string;

    @ApiProperty({ required: false, example: 'ana' })
    @EmptyToUndefined()
    @IsOptional()
    @IsString()
    @Length(1, 30, { message: 'Numele de utilizator trebuie să aibă între 1 și 30 de caractere' })
    @Matches(/^\S+$/, { message: 'Numele de utilizator nu poate avea spații' })
    username?: string;

    // Not `EmptyToUndefined`, which trims: a password is taken as it was typed.
    @ApiProperty({ required: false, example: 'o-parola-noua' })
    @IsOptional()
    @IsString()
    @MinLength(MIN_PASSWORD_LENGTH, { message: `Parola trebuie să aibă cel puțin ${MIN_PASSWORD_LENGTH} caractere` })
    password?: string;
}
