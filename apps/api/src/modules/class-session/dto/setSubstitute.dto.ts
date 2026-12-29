import { ApiProperty } from '@nestjs/swagger';
import { IsInt, ValidateIf } from 'class-validator';

export class SetSubstituteDto {
    // Required and nullable, not optional: an absent field would be a request that says nothing.
    @ApiProperty({ example: 2, nullable: true, description: "Who takes this one class; null gives it back to the group's teacher" })
    @ValidateIf((dto: SetSubstituteDto) => dto.teacherId !== null)
    @IsInt()
    teacherId: number | null;
}
