import {
  trimLowercase,
  trimOptional,
  trimString,
} from '@common/utils/trim.util';
import { ApiProperty, ApiPropertyOptional } from '@nestjs/swagger';
import { Transform, Type } from 'class-transformer';
import {
  IsEmail,
  IsMongoId,
  IsNotEmpty,
  IsNumber,
  IsOptional,
  IsString,
  MaxLength,
  Min,
} from 'class-validator';

export class CreateCareerApplicationDto {
  @ApiProperty({ example: '665f1a2b3c4d5e6f7a8b9c0d' })
  @Transform(trimString)
  @IsMongoId()
  careerPostId!: string;

  @ApiProperty({ example: 'Rahul Sharma' })
  @Transform(trimString)
  @IsString()
  @IsNotEmpty()
  @MaxLength(100)
  name!: string;

  @ApiProperty({ example: 'rahul@gmail.com' })
  @Transform(trimLowercase)
  @IsEmail()
  email!: string;

  @ApiProperty({ example: '9876543210' })
  @Transform(trimString)
  @IsString()
  @IsNotEmpty()
  @MaxLength(20)
  mobile!: string;

  @ApiPropertyOptional({ example: 2 })
  @IsOptional()
  @Type(() => Number)
  @IsNumber()
  @Min(0)
  experience?: number;

  @ApiPropertyOptional({ example: 'ABC Technologies' })
  @IsOptional()
  @Transform(trimOptional)
  @IsString()
  @MaxLength(150)
  currentCompany?: string;

  @ApiPropertyOptional({ example: 'Backend Developer' })
  @IsOptional()
  @Transform(trimOptional)
  @IsString()
  @MaxLength(150)
  currentDesignation?: string;

  @ApiPropertyOptional({ example: '6 LPA' })
  @IsOptional()
  @Transform(trimOptional)
  @IsString()
  @MaxLength(100)
  expectedSalary?: string;

  @ApiPropertyOptional({ example: '30 Days' })
  @IsOptional()
  @Transform(trimOptional)
  @IsString()
  @MaxLength(100)
  noticePeriod?: string;

  @ApiProperty({
    example: 'https://example.com/resume.pdf',
    description: 'Uploaded resume URL',
  })
  @Transform(trimString)
  @IsString()
  @IsNotEmpty()
  @MaxLength(500)
  resumeUrl!: string;

  @ApiPropertyOptional({
    example: 'I am interested in this position.',
  })
  @IsOptional()
  @Transform(trimOptional)
  @IsString()
  @MaxLength(3000)
  coverLetter?: string;
}
