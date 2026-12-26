import { ApiProperty } from "@nestjs/swagger";
import { IsNotEmpty, IsString, MaxLength, MinLength } from "class-validator";

export class ChangePasswordDto {
    @ApiProperty({ example: 'Admin@123', minLength: 8, maxLength: 128 })
    @IsString()
    @IsNotEmpty()
    @MinLength(8)
    @MaxLength(128)
    oldPassword: string;

    @ApiProperty({ example: 'Admin@12356', minLength: 8, maxLength: 128 })
    @IsString()
    @IsNotEmpty()
    @MinLength(8)
    @MaxLength(128)
    newPassword: string;

    @ApiProperty({ example: 'Admin@123456', minLength: 8, maxLength: 128 })
    @IsString()
    @IsNotEmpty()
    @MinLength(8)
    @MaxLength(128)
    confirmPassword: string;
}