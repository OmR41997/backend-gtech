import { StatusEnum } from '@common/enums/status.enum';
import { trimLowercase, trimOptional } from '@common/utils/trim.util';
import { BaseFilterDto } from '@core/dto/base-filter.dto';
import { ApiPropertyOptional } from '@nestjs/swagger';
import { Transform } from 'class-transformer';
import { IsEnum, IsOptional, IsString, MaxLength } from 'class-validator';
import { ClientSortByEnum } from '../enums/client-sort.enum';

export class QueryClientDto extends BaseFilterDto {
  @ApiPropertyOptional({
    description:
      'Search by name, slug, industry, description, contactPerson, email, phone, or country',
    example: 'acme',
  })
  @IsOptional()
  @Transform(trimOptional)
  @IsString()
  @MaxLength(100)
  search?: string;

  @ApiPropertyOptional({
    description: 'Filter by industry',
    example: 'IT',
  })
  @IsOptional()
  @Transform(trimOptional)
  @IsString()
  @MaxLength(120)
  industry?: string;

  @ApiPropertyOptional({
    description: 'Filter by country',
    example: 'India',
  })
  @IsOptional()
  @Transform(trimOptional)
  @IsString()
  @MaxLength(100)
  country?: string;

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
    enum: ClientSortByEnum,
    default: ClientSortByEnum.CREATED_AT,
  })
  @IsOptional()
  @IsEnum(ClientSortByEnum)
  sortBy?: ClientSortByEnum = ClientSortByEnum.CREATED_AT;
}
