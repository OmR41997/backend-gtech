import { StatusEnum } from '@common/enums/status.enum';
import {
  trimLowercase,
  trimOptional,
  trimString,
} from '@common/utils/trim.util';
import { ApiProperty, ApiPropertyOptional } from '@nestjs/swagger';
import { Transform, Type } from 'class-transformer';
import {
  IsEnum,
  IsInt,
  IsNotEmpty,
  IsOptional,
  IsString,
  MaxLength,
  Min,
} from 'class-validator';
import { HeroTextAlignmentEnum } from '../enums/hero.enum';

export class CreateHeroDto {
  @ApiPropertyOptional({ example: 'Custom Software Development' })
  @IsOptional()
  @Transform(trimOptional)
  @IsString()
  @MaxLength(120)
  category?: string;

  @ApiProperty({ example: 'Software Built Around Your Business' })
  @Transform(trimString)
  @IsString()
  @IsNotEmpty()
  @MaxLength(200)
  title!: string;

  @ApiProperty({
    example:
      'Custom software solutions designed to simplify operations and support business growth.',
  })
  @Transform(trimString)
  @IsString()
  @IsNotEmpty()
  @MaxLength(500)
  subtitle!: string;

  @ApiProperty({ example: '/assets/images/hero/hero-software.jpg' })
  @Transform(trimString)
  @IsString()
  @IsNotEmpty()
  @MaxLength(500)
  imageUrl!: string;

  @ApiPropertyOptional({
    example:
      'Software engineers collaborating at dual widescreen monitors in a modern office',
  })
  @IsOptional()
  @Transform(trimOptional)
  @IsString()
  @MaxLength(250)
  imageAlt?: string;

  @ApiPropertyOptional({ example: 'Explore Software Solutions' })
  @IsOptional()
  @Transform(trimOptional)
  @IsString()
  @MaxLength(80)
  ctaLabel?: string;

  @ApiPropertyOptional({ example: '/products#software' })
  @IsOptional()
  @Transform(trimOptional)
  @IsString()
  @MaxLength(300)
  ctaHref?: string;

  @ApiPropertyOptional({
    enum: HeroTextAlignmentEnum,
    default: HeroTextAlignmentEnum.LEFT,
    description: 'Horizontal alignment of hero slide text content',
  })
  @IsOptional()
  @Transform(trimLowercase)
  @IsEnum(HeroTextAlignmentEnum)
  textAlignment?: HeroTextAlignmentEnum;

  @ApiPropertyOptional({ example: 0, minimum: 0, default: 0 })
  @IsOptional()
  @Type(() => Number)
  @IsInt()
  @Min(0)
  order?: number;

  @ApiPropertyOptional({ enum: StatusEnum, default: StatusEnum.ACTIVE })
  @IsOptional()
  @Transform(trimLowercase)
  @IsEnum(StatusEnum)
  status?: StatusEnum;
}
