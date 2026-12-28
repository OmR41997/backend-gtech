import { trimLowercase, trimString } from '@common/utils/trim.util';
import { ApiProperty, ApiPropertyOptional } from '@nestjs/swagger';
import { Transform } from 'class-transformer';
import {
  IsEmail,
  IsNotEmpty,
  IsOptional,
  IsString,
  Matches,
  MaxLength,
} from 'class-validator';

export class CreateInquiryDto {
  @ApiProperty({ example: 'Rahul Sharma' })
  @Transform(trimString)
  @IsString()
  @IsNotEmpty()
  @MaxLength(100)
  name!: string;

  @ApiPropertyOptional({ example: 'rahul@gmail.com' })
  @IsOptional()
  @Transform(trimLowercase)
  @IsEmail()
  email?: string;

  @ApiPropertyOptional({
    example: '+919329872778',
    description: 'International phone number in E.164 format.',
    pattern: '^\\+[1-9]\\d{1,14}$',
  })
  @IsOptional()
  @Transform(trimString)
  @IsString()
  @Matches(/^\+[1-9]\d{1,14}$/, {
    message:
      'Phone must be a valid international number with country code (e.g. +919329872778)',
  })
  phone?: string;

  @ApiProperty({
    example: 'I want to contact you regarding our site.',
  })
  @Transform(trimString)
  @IsString()
  @IsNotEmpty()
  @MaxLength(2000)
  message!: string;

  @ApiProperty({ example: 'Korba, CG, 495677' })
  @Transform(trimString)
  @IsString()
  @IsNotEmpty()
  @MaxLength(500)
  address!: string;
}
