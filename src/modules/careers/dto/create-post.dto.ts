import {
  trimLowercase,
  trimOptional,
  trimString,
} from '@common/utils/trim.util';
import { ApiProperty, ApiPropertyOptional } from '@nestjs/swagger';
import { Transform, Type } from 'class-transformer';
import {
  IsArray,
  IsDate,
  IsEnum,
  IsNotEmpty,
  IsOptional,
  IsString,
  MaxLength,
  ValidateNested,
} from 'class-validator';
import { CareerStatusEnum, EmploymentTypeEnum } from '../enums/career.enum';
import { SalaryDto } from './salary.dto';

export class CreateCareerPostDto {
  @ApiProperty({ example: 'NestJS Developer' })
  @Transform(trimString)
  @IsString()
  @IsNotEmpty()
  @MaxLength(150)
  title!: string;

  @ApiPropertyOptional({
    example: 'nestjs-developer',
    description: 'URL-friendly slug. Auto-generated from title if omitted.',
  })
  @IsOptional()
  @Transform(trimOptional)
  @IsString()
  @MaxLength(150)
  slug?: string;

  @ApiPropertyOptional({
    enum: EmploymentTypeEnum,
    example: EmploymentTypeEnum.FULL_TIME,
  })
  @IsOptional()
  @Transform(trimLowercase)
  @IsEnum(EmploymentTypeEnum)
  employmentType?: EmploymentTypeEnum;

  @ApiProperty({
    example: '0 - 3 years',
    description: 'Required experience range (e.g. 0 - 3 years, Fresher, 2+ years)',
  })
  @Transform(trimString)
  @IsString()
  @IsNotEmpty()
  @MaxLength(100)
  experience!: string;

  @ApiProperty({
    example: 'BCA / MCA / B.Tech / Any Graduate',
    description: 'Required qualification for the role',
  })
  @Transform(trimString)
  @IsString()
  @IsNotEmpty()
  @MaxLength(250)
  qualification!: string;

  @ApiPropertyOptional({ example: 'Remote' })
  @IsOptional()
  @Transform(trimOptional)
  @IsString()
  @MaxLength(150)
  location?: string;

  @ApiPropertyOptional({
    type: () => SalaryDto,
    example: { min: 25000, max: 45000 },
  })
  @IsOptional()
  @ValidateNested()
  @Type(() => SalaryDto)
  salary?: SalaryDto;

  @ApiPropertyOptional({
    example: 'Looking for an experienced NestJS developer.',
  })
  @IsOptional()
  @Transform(trimOptional)
  @IsString()
  @MaxLength(5000)
  description?: string;

  @ApiPropertyOptional({
    type: [String],
    example: ['NestJS', 'TypeScript', 'MongoDB'],
  })
  @IsOptional()
  @IsArray()
  @IsString({ each: true })
  requirements?: string[];

  @ApiPropertyOptional({
    type: [String],
    example: ['Develop REST APIs', 'Maintain backend architecture'],
  })
  @IsOptional()
  @IsArray()
  @IsString({ each: true })
  responsibilities?: string[];

  @ApiPropertyOptional({
    type: String,
    format: 'date',
    example: '2027-01-30',
  })
  @IsOptional()
  @Type(() => Date)
  @IsDate()
  lastDate?: Date;

  @ApiPropertyOptional({
    enum: CareerStatusEnum,
    example: CareerStatusEnum.DRAFT,
    default: CareerStatusEnum.DRAFT,
  })
  @IsOptional()
  @Transform(trimLowercase)
  @IsEnum(CareerStatusEnum)
  status?: CareerStatusEnum;
}
