import { ApiProperty } from '@nestjs/swagger';
import { IsBoolean, IsEmail, IsOptional, IsPhoneNumber, IsString, Length, IsIn } from 'class-validator';
import { EmptyToUndefined } from 'src/common/empty-to-undefined';
import { NormalizePhone } from 'src/common/romanian-phone';
import { PARENT_RELATIONS, type ParentRelation } from 'src/entities/profile.entity';

export class UpdateProfileDto {
    @ApiProperty({ example: 'user@example.com', required: false })
    @EmptyToUndefined()
    @IsOptional()
    @IsEmail({}, { message: 'Adresa de email nu pare validă' })
    email?: string | null;

    /** `'RO'`, so the local `07xxxxxxxx` form is accepted alongside `+407xxxxxxxx`. */
    @ApiProperty({ example: '0712345678', required: false })
    @EmptyToUndefined()
    @NormalizePhone()
    @IsOptional()
    @IsString()
    @IsPhoneNumber('RO', { message: 'Numărul de telefon nu pare valid' })
    phone?: string | null;

    @ApiProperty({ example: 'John' })
    @EmptyToUndefined()
    @IsOptional()
    @IsString()
    @Length(1, 100, { message: 'Prenumele trebuie să aibă între 1 și 100 de caractere' })
    firstName?: string;

    @ApiProperty({ example: 'Doe' })
    @EmptyToUndefined()
    @IsOptional()
    @IsString()
    @Length(1, 100, { message: 'Numele trebuie să aibă între 1 și 100 de caractere' })
    lastName?: string;

    @ApiProperty({ example: '123 Main St', required: false })
    @EmptyToUndefined()
    @IsOptional()
    @IsString()
    @Length(1, 255, { message: 'Adresa are cel mult 255 de caractere' })
    address?: string | null;

    /**
     * Whether the family wants to hear from the school about anything beyond their own business —
     * E17/S4. It gates marketing and nothing else: invoices, receipts, a called-off class and the
     * child's own work never rest on it.
     */
    @ApiProperty({ example: true, required: false, description: 'Marketing only. Never gates transactional mail.' })
    @IsOptional()
    @IsBoolean()
    marketingOptIn?: boolean;

    /*
     * Who to call when a child is hurt and the parent does not answer — E11/S2.
     *
     * This is the endpoint step two of registration posts to, and the three fields were missing
     * from this DTO entirely, which is why `/user/profile-setup` never asked for them: `whitelist`
     * plus `forbidNonWhitelisted` means a field no DTO declares does not get ignored, it rejects
     * the whole request. So the screen that asks for the missing details (E18/S4, screen 6b) had no
     * endpoint to send them to, and the school's own families — the ones an admin types in from a
     * phone call, with nothing but a name — could never supply them at all.
     *
     * Optional here, and required on the screen. That is not a contradiction: this DTO is a partial
     * update, and a parent editing their address must not have to retype an emergency contact to do
     * it. What makes step two unskippable is `isProfileComplete`, which reads the stored row rather
     * than any one request — so the rule holds however the fields arrive. The shapes match
     * `RegisterDto`'s, so the two doors cannot disagree about what a valid contact looks like.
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
}
