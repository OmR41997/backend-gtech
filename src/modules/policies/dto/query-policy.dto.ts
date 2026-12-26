import { StatusEnum } from '@common/enums/status.enum';
import { trimLowercase, trimOptional } from '@common/utils/trim.util';
import { BaseFilterDto } from '@core/dto/base-filter.dto';
import { ApiPropertyOptional } from '@nestjs/swagger';
import { Transform } from 'class-transformer';
import { IsEnum, IsOptional, IsString, MaxLength } from 'class-validator';
import { PolicySortByEnum } from '../enums/policy-sort.enum';

export class QueryPolicyDto extends BaseFilterDto {
  @ApiPropertyOptional({
    description: 'Search by policy name, slug, or description',
    example: 'catalog',
  })
  @IsOptional()
  @Transform(trimOptional)
  @IsString()
  @MaxLength(100)
  search?: string;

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
    enum: PolicySortByEnum,
    default: PolicySortByEnum.NAME,
  })
  @IsOptional()
  @IsEnum(PolicySortByEnum)
  sortBy?: PolicySortByEnum = PolicySortByEnum.NAME;
}
