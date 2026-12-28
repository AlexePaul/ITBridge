import { IsBoolean, IsEmail, IsInt, IsNotEmpty, IsOptional, IsPhoneNumber, IsString, Length, IsIn } from 'class-validator';
import { Type } from 'class-transformer';
import { ApiProperty } from '@nestjs/swagger';
import { EmptyToUndefined } from 'src/common/empty-to-undefined';
import { NormalizePhone } from 'src/common/romanian-phone';
import { PARENT_RELATIONS, type ParentRelation } from 'src/entities/profile.entity';

export class CreateProfileDto {
    @ApiProperty({ example: 'user@example.com', required: false })
    @EmptyToUndefined()
    @IsOptional()
    @IsEmail({}, { message: 'Adresa de email nu pare validă' })
    email?: string | null;

    // `'RO'` rather than no region. Without it `@IsPhoneNumber()` demands E.164, so `0712345678` —
    // the way every parent in the country writes their own number, and the exact shape the setup
    // form enforces — was a 400. With the region, both that and `+40712345678` are accepted.
    @ApiProperty({ example: '0712345678', required: false, description: 'Accepts 07xxxxxxxx or +407xxxxxxxx' })
    @EmptyToUndefined()
    @NormalizePhone()
    @IsOptional()
    @IsString()
    @IsPhoneNumber('RO', { message: 'Numărul de telefon nu pare valid' })
    phone?: string | null;

    @ApiProperty({ example: 'John' })
    @IsString()
    @IsNotEmpty()
    @Length(1, 100, { message: 'Prenumele trebuie să aibă între 1 și 100 de caractere' })
    firstName: string;

    @ApiProperty({ example: 'Doe' })
    @IsString()
    @IsNotEmpty()
    @Length(1, 100, { message: 'Numele trebuie să aibă între 1 și 100 de caractere' })
    lastName: string;

    @ApiProperty({ example: '123 Main St', required: false })
    @EmptyToUndefined()
    @IsOptional()
    @IsString()
    @Length(1, 255, { message: 'Adresa are cel mult 255 de caractere' })
    address?: string | null;

    /*
     * Who to call when a child is hurt and the parent does not answer — E11/S2.
     *
     * Optional here and required in `RegisterDto`, which is the same split the contact fields above
     * already make: a parent signing themselves up gives everything, an admin typing a family in
     * from a phone call gives a name and fills the rest in later. The shapes match `RegisterDto`'s,
     * so the two doors cannot disagree about what a valid contact looks like.
     */
    @ApiProperty({ example: 'Ana Popescu', required: false })
    @EmptyToUndefined()
    @IsOptional()
    @IsString()
    @Length(1, 200, { message: 'Numele persoanei de contact are cel mult 200 de caractere' })
    emergencyContactName?: string;

    @ApiProperty({ example: 'bunica', required: false })
    @EmptyToUndefined()
    @IsOptional()
    @IsString()
    @Length(1, 100, { message: 'Relația cu copilul are cel mult 100 de caractere' })
    emergencyContactRelation?: string;

    @ApiProperty({ example: '0723456789', required: false })
    @EmptyToUndefined()
    @NormalizePhone()
    @IsOptional()
    @IsString()
    @IsPhoneNumber('RO', { message: 'Numărul persoanei de contact nu pare valid' })
    emergencyContactPhone?: string;

    /** What the main contact is to the children. */
    @ApiProperty({ enum: PARENT_RELATIONS, required: false })
    @EmptyToUndefined()
    @IsOptional()
    @IsIn(PARENT_RELATIONS, { message: 'Alege mama, tata sau altcineva' })
    relation?: ParentRelation | null;

    /*
     * The other parent, all of it optional. `null` clears a field on an update: an emptied box
     * reaches the pipe as "" and is read as "not sent", so clearing has to be said explicitly.
     */
    @ApiProperty({ example: 'Mihai', required: false })
    @EmptyToUndefined()
    @IsOptional()
    @IsString()
    @Length(1, 100, { message: 'Prenumele celuilalt părinte are cel mult 100 de caractere' })
    secondFirstName?: string | null;

    @ApiProperty({ example: 'Popescu', required: false })
    @EmptyToUndefined()
    @IsOptional()
    @IsString()
    @Length(1, 100, { message: 'Numele celuilalt părinte are cel mult 100 de caractere' })
    secondLastName?: string | null;

    @ApiProperty({ example: '0723456789', required: false })
    @EmptyToUndefined()
    @NormalizePhone()
    @IsOptional()
    @IsString()
    @IsPhoneNumber('RO', { message: 'Numărul celuilalt părinte nu pare valid' })
    secondPhone?: string | null;

    @ApiProperty({ example: 'user@example.com', required: false })
    @EmptyToUndefined()
    @IsOptional()
    @IsEmail({}, { message: 'Adresa de email a celuilalt părinte nu pare validă' })
    secondEmail?: string | null;

    @ApiProperty({ enum: PARENT_RELATIONS, required: false })
    @EmptyToUndefined()
    @IsOptional()
    @IsIn(PARENT_RELATIONS, { message: 'Alege mama, tata sau altcineva' })
    secondRelation?: ParentRelation | null;

    @ApiProperty({ required: false, description: 'The second parent gets the messages about invoices' })
    @IsOptional()
    @IsBoolean()
    messagesToSecond?: boolean;

    // `@IsInt` was missing entirely: the only field in any DTO with no type decorator at all, so
    // `userId: "abc"` sailed past the pipe and failed in Postgres as a 22P02 instead.
    @ApiProperty({ example: 1, required: false, description: 'User ID' })
    @IsOptional()
    @Type(() => Number)
    @IsInt()
    userId?: number;
}
