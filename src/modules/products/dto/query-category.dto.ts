import { StatusEnum } from '@common/enums/status.enum';
import { trimLowercase, trimOptional } from '@common/utils/trim.util';
import { BaseFilterDto } from '@core/dto/base-filter.dto';
import { ApiPropertyOptional } from '@nestjs/swagger';
import { Transform } from 'class-transformer';
import { IsEnum, IsOptional, IsString, MaxLength } from 'class-validator';
import { CategorySortByEnum } from '../enums/category-sort.enum';

export class QueryCategoryDto extends BaseFilterDto {
  @ApiPropertyOptional({
    description: 'Search by category name, slug, or description',
    example: 'cctv',
  })
  @IsOptional()
  @Transform(trimOptional)
  @IsString()
  @MaxLength(100)
  search?: string;

  @ApiPropertyOptional({
    description:
      'Filter by parent category (ObjectId, public CAT ID, slug, or "root"/"null" for top-level categories)',
    example: 'root',
  })
  @IsOptional()
  @Transform(trimOptional)
  @IsString()
  @MaxLength(150)
  parentId?: string;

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
    enum: CategorySortByEnum,
    default: CategorySortByEnum.ORDER,
  })
  @IsOptional()
  @IsEnum(CategorySortByEnum)
  sortBy?: CategorySortByEnum = CategorySortByEnum.ORDER;
}
