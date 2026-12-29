import { ApiProperty } from '@nestjs/swagger';
import { IsString, Length, Matches, MinLength } from 'class-validator';
import { Trim } from 'src/common/trim';
import { MIN_PASSWORD_LENGTH } from 'src/modules/auth/password.service';

export class CreateTeacherDto {
    @ApiProperty({ example: 'Ana' })
    @Trim()
    @IsString()
    @Length(1, 60, { message: 'Scrie numele, de cel mult 60 de caractere' })
    name: string;

    @ApiProperty({ example: 'ana' })
    @Trim()
    @IsString()
    @Length(1, 30, { message: 'Numele de utilizator trebuie să aibă între 1 și 30 de caractere' })
    @Matches(/^\S+$/, { message: 'Numele de utilizator nu poate avea spații' })
    username: string;

    @ApiProperty({ example: 'o-parola-noua' })
    @IsString()
    @MinLength(MIN_PASSWORD_LENGTH, { message: `Parola trebuie să aibă cel puțin ${MIN_PASSWORD_LENGTH} caractere` })
    password: string;
}
