import { StatusEnum } from '@common/enums/status.enum';
import { trimLowercase, trimOptional } from '@common/utils/trim.util';
import { BaseFilterDto } from '@core/dto/base-filter.dto';
import { ApiPropertyOptional } from '@nestjs/swagger';
import { Transform } from 'class-transformer';
import { IsEnum, IsOptional, IsString, MaxLength } from 'class-validator';
import { HeroSortByEnum } from '../enums/hero.enum';

export class QueryHeroDto extends BaseFilterDto {
  @ApiPropertyOptional({
    description: 'Search by title, category, or subtitle',
    example: 'software',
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
    enum: HeroSortByEnum,
    default: HeroSortByEnum.ORDER,
  })
  @IsOptional()
  @IsEnum(HeroSortByEnum)
  sortBy?: HeroSortByEnum = HeroSortByEnum.ORDER;
}
