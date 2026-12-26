import { ApiProperty, ApiPropertyOptional } from '@nestjs/swagger';
import {
  IsEnum,
  IsNotEmpty,
  IsOptional,
  IsString,
  MaxLength,
  MinLength,
} from 'class-validator';
import { ResetTypeEnum } from '../enums/reset.enum';

export class ResetVerificationDto {
  @ApiProperty({ enum: ResetTypeEnum, example: ResetTypeEnum.OTP })
  @IsEnum(ResetTypeEnum)
  type!: ResetTypeEnum;

  @ApiProperty({
    example: '123456',
    maxLength: 256,
    description: 'OTP code or reset token to verify.',
  })
  @IsString()
  @IsNotEmpty()
  @MaxLength(256)
  value!: string;

  @ApiPropertyOptional({
    example: 'admin@billing.com',
    maxLength: 254,
    description: 'Required when verifying an OTP. Optional for reset token verification.',
  })
  @IsOptional()
  @IsString()
  @IsNotEmpty()
  @MaxLength(254)
  identifier?: string;

  @ApiPropertyOptional({
    example: 'Admin@123456',
    minLength: 8,
    maxLength: 128,
    description: 'Optional new password to set immediately upon successful verification.',
  })
  @IsOptional()
  @IsString()
  @IsNotEmpty()
  @MinLength(8)
  @MaxLength(128)
  newPassword?: string;

  @ApiPropertyOptional({
    example: 'Admin@123456',
    minLength: 8,
    maxLength: 128,
    description: 'Must match newPassword when setting a new password.',
  })
  @IsOptional()
  @IsString()
  @IsNotEmpty()
  @MinLength(8)
  @MaxLength(128)
  confirmPassword?: string;
}