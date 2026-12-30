import { StatusEnum } from '@common/enums/status.enum';
import {
  toBoolean,
  trimLowercase,
  trimOptional,
} from '@common/utils/trim.util';
import { BaseFilterDto } from '@core/dto/base-filter.dto';
import { ApiPropertyOptional } from '@nestjs/swagger';
import { Transform } from 'class-transformer';
import {
  IsBoolean,
  IsEnum,
  IsOptional,
  IsString,
  MaxLength,
} from 'class-validator';
import {
  ProductCategoryEnum,
  ProductSortByEnum,
  SoftwarePlatformEnum,
} from '../enums/product.enum';

export class QueryProductDto extends BaseFilterDto {
  @ApiPropertyOptional({
    description:
      'Search by name, slug, summary, sub-category, brand, features, or variant name',
    example: 'cctv',
  })
  @IsOptional()
  @Transform(trimOptional)
  @IsString()
  @MaxLength(100)
  search?: string;

  @ApiPropertyOptional({
    description: 'Filter by product category (hardware or software)',
    enum: ProductCategoryEnum,
  })
  @IsOptional()
  @Transform(trimLowercase)
  @IsEnum(ProductCategoryEnum)
  category?: ProductCategoryEnum;

  @ApiPropertyOptional({
    description: 'Filter by sub-category label',
    example: 'Surveillance',
  })
  @IsOptional()
  @Transform(trimOptional)
  @IsString()
  @MaxLength(120)
  subCategory?: string;

  @ApiPropertyOptional({
    description:
      'Filter by Category reference (ObjectId, public CAT ID, or slug)',
    example: 'cctv-cameras',
  })
  @IsOptional()
  @Transform(trimOptional)
  @IsString()
  @MaxLength(150)
  categoryId?: string;

  @ApiPropertyOptional({
    description: 'Filter by software platform (software products)',
    enum: SoftwarePlatformEnum,
  })
  @IsOptional()
  @Transform(trimLowercase)
  @IsEnum(SoftwarePlatformEnum)
  platform?: SoftwarePlatformEnum;

  @ApiPropertyOptional({
    description: 'Filter by featured flag',
    example: true,
  })
  @IsOptional()
  @Transform(toBoolean)
  @IsBoolean()
  isFeatured?: boolean;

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
    enum: ProductSortByEnum,
    default: ProductSortByEnum.ORDER,
  })
  @IsOptional()
  @IsEnum(ProductSortByEnum)
  sortBy?: ProductSortByEnum = ProductSortByEnum.ORDER;
}
