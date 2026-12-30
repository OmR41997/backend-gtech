import {
  trimOptional,
  trimString,
} from '@common/utils/trim.util';
import { ApiProperty, ApiPropertyOptional } from '@nestjs/swagger';
import { Transform } from 'class-transformer';
import {
  IsEmail,
  IsNotEmpty,
  IsOptional,
  IsString,
  IsUrl,
  Matches,
  MaxLength,
} from 'class-validator';

const trimLowercaseOptional = ({ value }: { value: unknown }): unknown => {
  if (typeof value !== 'string') return value;
  const trimmed = value.trim().toLowerCase();
  return trimmed.length === 0 ? undefined : trimmed;
};

export class CreateClientDto {
  @ApiProperty({
    example: 'Acme Corporation',
    description: 'Client or company name',
  })
  @Transform(trimString)
  @IsString()
  @IsNotEmpty()
  @MaxLength(200)
  name!: string;

  @ApiPropertyOptional({
    example: 'https://cdn.example.com/clients/acme-logo.png',
    description: 'Client logo URL or relative asset path',
  })
  @IsOptional()
  @Transform(trimOptional)
  @IsString()
  @MaxLength(2048)
  logo?: string;

  @ApiPropertyOptional({
    example: 'https://www.acme.com',
    description: 'Official client website URL',
  })
  @IsOptional()
  @Transform(trimOptional)
  @IsUrl({ protocols: ['http', 'https'], require_protocol: true })
  @MaxLength(2048)
  website?: string;

  @ApiPropertyOptional({
    example: 'IT',
    description: 'Client industry (e.g. IT, Education, Healthcare)',
  })
  @IsOptional()
  @Transform(trimOptional)
  @IsString()
  @MaxLength(120)
  industry?: string;

  @ApiPropertyOptional({
    example: 'Enterprise technology provider specializing in cloud solutions.',
    description: 'Short client description',
  })
  @IsOptional()
  @Transform(trimOptional)
  @IsString()
  @MaxLength(1000)
  description?: string;

  @ApiPropertyOptional({
    example: 'Rahul Sharma',
    description: 'Main contact person name',
  })
  @IsOptional()
  @Transform(trimOptional)
  @IsString()
  @MaxLength(150)
  contactPerson?: string;

  @ApiPropertyOptional({
    example: 'contact@acme.com',
    description: 'Contact email address',
  })
  @IsOptional()
  @Transform(trimLowercaseOptional)
  @IsEmail()
  @MaxLength(254)
  email?: string;

  @ApiPropertyOptional({
    example: '+919329872778',
    description: 'International contact number in E.164 format.',
    pattern: '^\\+[1-9]\\d{1,14}$',
  })
  @IsOptional()
  @Transform(trimOptional)
  @IsString()
  @Matches(/^\+[1-9]\d{1,14}$/, {
    message:
      'Phone must be a valid international number with country code (e.g. +919329872778)',
  })
  phone?: string;

  @ApiPropertyOptional({
    example: 'India',
    description: 'Client country',
  })
  @IsOptional()
  @Transform(trimOptional)
  @IsString()
  @MaxLength(100)
  country?: string;
}
