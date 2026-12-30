import { trimOptional, trimString } from '@common/utils/trim.util';
import { ApiProperty, ApiPropertyOptional } from '@nestjs/swagger';
import { Transform } from 'class-transformer';
import {
  IsArray,
  IsNotEmpty,
  IsOptional,
  IsString,
  MaxLength,
} from 'class-validator';

export class ProductVariantDto {
  @ApiProperty({ example: 'ASM-AHD-WB13L2' })
  @Transform(trimString)
  @IsString()
  @IsNotEmpty()
  @MaxLength(150)
  name!: string;

  @ApiPropertyOptional({ example: 'CAM-WB13L2' })
  @IsOptional()
  @Transform(trimOptional)
  @IsString()
  @MaxLength(100)
  sku?: string;

  @ApiProperty({ example: '/assets/images/products/cctv1.jpg' })
  @Transform(trimString)
  @IsString()
  @IsNotEmpty()
  @MaxLength(500)
  imageUrl!: string;

  @ApiPropertyOptional({
    type: [String],
    example: [
      '720P / 960P real-time image, high resolution, true color',
      'AHD lossless video output',
    ],
  })
  @IsOptional()
  @IsArray()
  @IsString({ each: true })
  @MaxLength(300, { each: true })
  specs?: string[];
}
