import { trimOptional, trimString } from '@common/utils/trim.util';
import { ApiProperty, ApiPropertyOptional } from '@nestjs/swagger';
import { Transform, Type } from 'class-transformer';
import {
  IsInt,
  IsNotEmpty,
  IsOptional,
  IsString,
  MaxLength,
  Min,
} from 'class-validator';

export class CreateCategoryDto {
  @ApiProperty({
    example: 'CCTV Cameras',
    description: 'Category name',
  })
  @Transform(trimString)
  @IsString()
  @IsNotEmpty()
  @MaxLength(120)
  name!: string;

  @ApiPropertyOptional({
    example: 'CAT-ABC123',
    nullable: true,
    description:
      'Optional parent category identifier (ObjectId, public CAT ID, or slug). Omit or pass null for a root category.',
  })
  @IsOptional()
  @Transform(trimOptional)
  @IsString()
  @MaxLength(150)
  parentId?: string | null;

  @ApiPropertyOptional({
    example: 'Indoor and outdoor surveillance cameras.',
    description: 'Optional category description',
  })
  @IsOptional()
  @Transform(trimOptional)
  @IsString()
  @MaxLength(500)
  description?: string;

  @ApiPropertyOptional({
    example: '/assets/images/categories/cctv.jpg',
    description: 'Optional category image URL or relative asset path',
  })
  @IsOptional()
  @Transform(trimOptional)
  @IsString()
  @MaxLength(2048)
  imageUrl?: string;

  @ApiPropertyOptional({ example: 0, minimum: 0, default: 0 })
  @IsOptional()
  @Type(() => Number)
  @IsInt()
  @Min(0)
  order?: number;
}
