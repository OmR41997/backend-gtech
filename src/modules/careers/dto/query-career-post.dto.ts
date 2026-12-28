import { trimLowercase, trimOptional } from '@common/utils/trim.util';
import { BaseFilterDto } from '@core/dto/base-filter.dto';
import { ApiPropertyOptional } from '@nestjs/swagger';
import { Transform } from 'class-transformer';
import { IsEnum, IsOptional, IsString, MaxLength } from 'class-validator';
import { CareerStatusEnum, EmploymentTypeEnum } from '../enums/career.enum';
import { CareerPostSortByEnum } from '../enums/career-sort.enum';

export class QueryCareerPostDto extends BaseFilterDto {
  @ApiPropertyOptional({
    description: 'Search by title, slug, location, or description',
    example: 'nestjs',
  })
  @IsOptional()
  @Transform(trimOptional)
  @IsString()
  @MaxLength(100)
  search?: string;

  @ApiPropertyOptional({
    description: 'Filter by career post status',
    enum: CareerStatusEnum,
  })
  @IsOptional()
  @Transform(trimLowercase)
  @IsEnum(CareerStatusEnum)
  status?: CareerStatusEnum;

  @ApiPropertyOptional({
    description: 'Filter by employment type',
    enum: EmploymentTypeEnum,
  })
  @IsOptional()
  @Transform(trimLowercase)
  @IsEnum(EmploymentTypeEnum)
  employmentType?: EmploymentTypeEnum;

  @ApiPropertyOptional({
    description: 'Filter by location',
    example: 'Remote',
  })
  @IsOptional()
  @Transform(trimOptional)
  @IsString()
  @MaxLength(100)
  location?: string;

  @ApiPropertyOptional({
    description: 'Sort field',
    enum: CareerPostSortByEnum,
    default: CareerPostSortByEnum.CREATED_AT,
  })
  @IsOptional()
  @IsEnum(CareerPostSortByEnum)
  sortBy?: CareerPostSortByEnum = CareerPostSortByEnum.CREATED_AT;
}
