import { StatusEnum } from '@common/enums/status.enum';
import { trimLowercase, trimOptional } from '@common/utils/trim.util';
import { BaseFilterDto } from '@core/dto/base-filter.dto';
import { ApiPropertyOptional } from '@nestjs/swagger';
import { Transform } from 'class-transformer';
import { IsEnum, IsOptional, IsString, MaxLength } from 'class-validator';
import { OrganizationSortByEnum } from '../enums/organization-sort.enum';
import { OrganizationTypeEnum } from '../enums/organization-type.enum';

export class QueryOrganizationDto extends BaseFilterDto {
  @ApiPropertyOptional({
    description: 'Search by organization name or code',
    example: 'Acme',
  })
  @IsOptional()
  @Transform(trimOptional)
  @IsString()
  @MaxLength(150)
  search?: string;

  @ApiPropertyOptional({
    description: 'Filter by organization type',
    enum: OrganizationTypeEnum,
  })
  @IsOptional()
  @Transform(trimLowercase)
  @IsEnum(OrganizationTypeEnum)
  type?: OrganizationTypeEnum;

  @ApiPropertyOptional({
    description: 'Filter by status',
    enum: StatusEnum,
  })
  @IsOptional()
  @Transform(trimLowercase)
  @IsEnum(StatusEnum)
  status?: StatusEnum;

  @ApiPropertyOptional({
    description: 'Sort field',
    enum: OrganizationSortByEnum,
    default: OrganizationSortByEnum.NAME,
  })
  @IsOptional()
  @IsEnum(OrganizationSortByEnum)
  sortBy?: OrganizationSortByEnum = OrganizationSortByEnum.NAME;
}
