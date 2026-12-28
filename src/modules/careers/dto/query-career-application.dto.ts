import { trimLowercase, trimOptional } from '@common/utils/trim.util';
import { BaseFilterDto } from '@core/dto/base-filter.dto';
import { ApiPropertyOptional } from '@nestjs/swagger';
import { Transform } from 'class-transformer';
import {
  IsEnum,
  IsMongoId,
  IsOptional,
  IsString,
  MaxLength,
} from 'class-validator';
import { CareerApplicationStatusEnum } from '../enums/career.enum';
import { CareerApplicationSortByEnum } from '../enums/career-sort.enum';

export class QueryCareerApplicationDto extends BaseFilterDto {
  @ApiPropertyOptional({
    description:
      'Search by applicant name, email, mobile, current company, or designation',
    example: 'rahul',
  })
  @IsOptional()
  @Transform(trimOptional)
  @IsString()
  @MaxLength(100)
  search?: string;

  @ApiPropertyOptional({
    description: 'Filter by career post ObjectId',
    example: '665f1a2b3c4d5e6f7a8b9c0d',
  })
  @IsOptional()
  @IsMongoId()
  careerPostId?: string;

  @ApiPropertyOptional({
    description: 'Filter by application status',
    enum: CareerApplicationStatusEnum,
  })
  @IsOptional()
  @Transform(trimLowercase)
  @IsEnum(CareerApplicationStatusEnum)
  status?: CareerApplicationStatusEnum;

  @ApiPropertyOptional({
    description: 'Sort field',
    enum: CareerApplicationSortByEnum,
    default: CareerApplicationSortByEnum.CREATED_AT,
  })
  @IsOptional()
  @IsEnum(CareerApplicationSortByEnum)
  sortBy?: CareerApplicationSortByEnum = CareerApplicationSortByEnum.CREATED_AT;
}
