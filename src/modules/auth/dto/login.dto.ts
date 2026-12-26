import { trimLowercase } from '@common/utils/trim.util';
import { ApiProperty, ApiPropertyOptional } from '@nestjs/swagger';
import { Transform } from 'class-transformer';
import {
  IsEmail,
  IsNotEmpty,
  IsOptional,
  IsString,
  MaxLength,
  MinLength,
} from 'class-validator';

export class LoginDto {
  @ApiProperty({ example: 'admin@billing.com', maxLength: 254 })
  @Transform(trimLowercase)
  @IsEmail()
  @IsNotEmpty()
  @MaxLength(254)
  email!: string;

  @ApiProperty({ example: 'Admin@123', minLength: 8, maxLength: 128 })
  @IsString()
  @IsNotEmpty()
  @MinLength(8)
  @MaxLength(128)
  password!: string;

  @ApiPropertyOptional({
    example: 'vendor',
    maxLength: 50,
    description:
      'Optional active role code when a user holds multiple active roles. If omitted, resolved automatically from the user record.',
  })
  @IsOptional()
  @Transform(trimLowercase)
  @IsString()
  @IsNotEmpty()
  @MaxLength(50)
  roleCode?: string;
}
