import {
  trimCollapseSpaces,
  trimLowercase,
  trimUppercase,
} from '@common/utils/trim.util';
import { ApiProperty, ApiPropertyOptional } from '@nestjs/swagger';
import { Transform } from 'class-transformer';
import {
  IsEnum,
  IsNotEmpty,
  IsOptional,
  IsString,
  Matches,
  MaxLength,
  MinLength,
} from 'class-validator';
import { OrganizationTypeEnum } from '../enums/organization-type.enum';

export class OrganizationInfoDto {
  @ApiProperty({ example: 'Acme Corporation', maxLength: 150 })
  @Transform(trimCollapseSpaces)
  @IsString()
  @IsNotEmpty()
  @MinLength(2)
  @MaxLength(150)
  name!: string;

  @ApiPropertyOptional({
    example: 'ACME_CORP',
    maxLength: 50,
    description:
      'Optional unique organization code. Auto-generated from name behind the scenes when omitted.',
  })
  @IsOptional()
  @Transform(trimUppercase)
  @IsString()
  @IsNotEmpty()
  @MinLength(2)
  @MaxLength(50)
  @Matches(/^[A-Z0-9_-]+$/, {
    message:
      'code may contain only uppercase letters, numbers, underscores, and hyphens.',
  })
  code?: string;

  @ApiProperty({
    enum: OrganizationTypeEnum,
    example: OrganizationTypeEnum.VENDOR,
    description: 'Organization type.',
  })
  @Transform(trimLowercase)
  @IsEnum(OrganizationTypeEnum)
  type!: OrganizationTypeEnum;
}

export class CreateOrganizationDto extends OrganizationInfoDto {
  @ApiPropertyOptional({
    example: 'USR-01HZY...',
    description:
      'Target owner user ID (ObjectId or public USR ID). Required when an admin creates an organization on behalf of another user; defaults to the authenticated user when omitted.',
  })
  @IsOptional()
  @Transform(trimCollapseSpaces)
  @IsString()
  @IsNotEmpty()
  userId?: string;
}
