import { trimOptional } from '@common/utils/trim.util';
import { BaseFilterDto } from '@core/dto/base-filter.dto';
import { ApiPropertyOptional } from '@nestjs/swagger';
import { Transform, Type } from 'class-transformer';
import {
  IsEnum,
  IsInt,
  IsOptional,
  IsString,
  Max,
  MaxLength,
  Min,
} from 'class-validator';
import { TestimonialSortByEnum } from '../enums/testimonial-sort.enum';

export class QueryTestimonialDto extends BaseFilterDto {
  @ApiPropertyOptional({
    description: 'Search by author name, company, or message',
    example: 'amit',
  })
  @IsOptional()
  @Transform(trimOptional)
  @IsString()
  @MaxLength(100)
  search?: string;

  @ApiPropertyOptional({
    description: 'Filter by rating (1 to 5)',
    minimum: 1,
    maximum: 5,
  })
  @IsOptional()
  @Type(() => Number)
  @IsInt()
  @Min(1)
  @Max(5)
  rating?: number;

  @ApiPropertyOptional({
    description: 'Sort field',
    enum: TestimonialSortByEnum,
    default: TestimonialSortByEnum.CREATED_AT,
  })
  @IsOptional()
  @IsEnum(TestimonialSortByEnum)
  sortBy?: TestimonialSortByEnum = TestimonialSortByEnum.CREATED_AT;
}
