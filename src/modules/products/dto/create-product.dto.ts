import {
  toBoolean,
  toLowercaseArray,
  trimLowercase,
  trimOptional,
  trimString,
} from '@common/utils/trim.util';
import { ApiProperty, ApiPropertyOptional } from '@nestjs/swagger';
import { Transform, Type } from 'class-transformer';
import {
  IsArray,
  IsBoolean,
  IsEnum,
  IsInt,
  IsNotEmpty,
  IsOptional,
  IsString,
  MaxLength,
  Min,
  ValidateIf,
  ValidateNested,
} from 'class-validator';
import {
  ProductCategoryEnum,
  SoftwarePlatformEnum,
} from '../enums/product.enum';
import { ProductVariantDto } from './product-variant.dto';

export class CreateProductDto {
  @ApiPropertyOptional({
    enum: ProductCategoryEnum,
    example: ProductCategoryEnum.SOFTWARE,
    description:
      'Primary product classification (hardware or software). Auto-derived from parent category when categoryId is provided.',
  })
  @ValidateIf((dto: CreateProductDto) => !dto.categoryId)
  @Transform(trimLowercase)
  @IsEnum(ProductCategoryEnum)
  category?: ProductCategoryEnum;

  @ApiPropertyOptional({
    example: 'Accounting & Inventory',
    description: 'Optional sub-category label (e.g. Education ERP, Surveillance)',
  })
  @IsOptional()
  @Transform(trimOptional)
  @IsString()
  @MaxLength(120)
  subCategory?: string;

  @ApiPropertyOptional({
    example: 'CAT-ABC123',
    nullable: true,
    description:
      'Optional reference to a hierarchical Category document (ObjectId, public CAT ID, or slug).',
  })
  @IsOptional()
  @Transform(trimOptional)
  @IsString()
  @MaxLength(150)
  categoryId?: string | null;

  @ApiProperty({ example: 'Trading Management Software' })
  @Transform(trimString)
  @IsString()
  @IsNotEmpty()
  @MaxLength(200)
  name!: string;

  @ApiProperty({ example: '/assets/images/products/Speed Plus Splash.jpg' })
  @Transform(trimString)
  @IsString()
  @IsNotEmpty()
  @MaxLength(500)
  imageUrl!: string;

  @ApiPropertyOptional({
    example: 'Trading Management Software interface preview',
  })
  @IsOptional()
  @Transform(trimOptional)
  @IsString()
  @MaxLength(250)
  imageAlt?: string;

  @ApiProperty({
    example:
      'Complete financial accounting software with billing, stock management, replacements, and customizable reporting for traders.',
  })
  @Transform(trimString)
  @IsString()
  @IsNotEmpty()
  @MaxLength(1000)
  summary!: string;

  @ApiPropertyOptional({
    type: [String],
    example: [
      'Configure your own bill format',
      'Complete financial accounting with stock management',
    ],
  })
  @IsOptional()
  @IsArray()
  @IsString({ each: true })
  @MaxLength(400, { each: true })
  features?: string[];

  @ApiPropertyOptional({
    example: 'Supporting DLL file is required to run desktop installations.',
  })
  @IsOptional()
  @Transform(trimOptional)
  @IsString()
  @MaxLength(1000)
  note?: string;

  @ApiPropertyOptional({
    example: false,
    default: false,
    description: 'Whether to feature this product on homepage sections',
  })
  @IsOptional()
  @Transform(toBoolean)
  @IsBoolean()
  isFeatured?: boolean;

  @ApiPropertyOptional({ example: 0, minimum: 0, default: 0 })
  @IsOptional()
  @Type(() => Number)
  @IsInt()
  @Min(0)
  order?: number;

  // Software-specific fields (only valid when category === 'software')
  @ApiPropertyOptional({
    example: '10.0',
    description: 'Software version (software products only)',
  })
  @IsOptional()
  @Transform(trimOptional)
  @IsString()
  @MaxLength(50)
  version?: string;

  @ApiPropertyOptional({
    enum: SoftwarePlatformEnum,
    isArray: true,
    example: [SoftwarePlatformEnum.DESKTOP],
    description: 'Supported platforms (software products only)',
  })
  @IsOptional()
  @Transform(toLowercaseArray)
  @IsArray()
  @IsEnum(SoftwarePlatformEnum, { each: true })
  platforms?: SoftwarePlatformEnum[];

  @ApiPropertyOptional({
    example: '/utility',
    description: 'Installer or utility download URL (software products only)',
  })
  @IsOptional()
  @Transform(trimOptional)
  @IsString()
  @MaxLength(500)
  downloadUrl?: string;

  @ApiPropertyOptional({
    example: 'https://demo.example.com/speed-plus',
    description: 'Live demo URL (software products only)',
  })
  @IsOptional()
  @Transform(trimOptional)
  @IsString()
  @MaxLength(500)
  demoUrl?: string;

  @ApiPropertyOptional({
    type: [String],
    example: ['Windows 10 or later', '4 GB RAM'],
    description: 'Minimum system requirements (software products only)',
  })
  @IsOptional()
  @IsArray()
  @IsString({ each: true })
  @MaxLength(300, { each: true })
  systemRequirements?: string[];

  // Hardware-specific fields (only valid when category === 'hardware')
  @ApiPropertyOptional({
    example: 'Gtech Security',
    description: 'Brand or manufacturer (hardware products only)',
  })
  @IsOptional()
  @Transform(trimOptional)
  @IsString()
  @MaxLength(120)
  brand?: string;

  @ApiPropertyOptional({
    example: '1 Year Local Warranty',
    description: 'Warranty terms (hardware products only)',
  })
  @IsOptional()
  @Transform(trimOptional)
  @IsString()
  @MaxLength(200)
  warranty?: string;

  @ApiPropertyOptional({
    type: () => [ProductVariantDto],
    description: 'Hardware models and specifications (hardware products only)',
  })
  @IsOptional()
  @IsArray()
  @ValidateNested({ each: true })
  @Type(() => ProductVariantDto)
  variants?: ProductVariantDto[];
}
