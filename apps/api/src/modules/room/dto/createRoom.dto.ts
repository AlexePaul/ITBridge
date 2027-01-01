import { ApiProperty } from '@nestjs/swagger';
import { IsBoolean, IsInt, IsOptional, IsString, Length, Min } from 'class-validator';

export class CreateRoomDto {
    @ApiProperty({ example: 'Sala 1', description: 'Unique within its location' })
    @IsString()
    @Length(1, 120)
    name: string;

    @ApiProperty({ example: 1, description: 'Id of the location this room belongs to' })
    @IsInt()
    locationId: number;

    @ApiProperty({ example: 10, description: 'Computers in the room, which is how many children fit in each of its groups' })
    @IsInt({ message: 'Scrie câte calculatoare are sala.' })
    @Min(1, { message: 'Sala are nevoie de cel puțin un calculator.' })
    computers: number;

    @ApiProperty({ required: false, example: true })
    @IsOptional()
    @IsBoolean()
    hasProjector?: boolean;

    @ApiProperty({ required: false, example: true })
    @IsOptional()
    @IsBoolean()
    hasWhiteboard?: boolean;

    @ApiProperty({ required: false, example: true })
    @IsOptional()
    @IsBoolean()
    isActive?: boolean;
}
