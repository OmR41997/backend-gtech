import { trimLowercase, trimOptional } from '@common/utils/trim.util';
import { BaseFilterDto } from '@core/dto/base-filter.dto';
import { ApiPropertyOptional } from '@nestjs/swagger';
import { Transform } from 'class-transformer';
import { IsEnum, IsOptional, IsString, MaxLength } from 'class-validator';
import { InquiryStatusEnum } from '../enums/inquiry.enum';
import { InquirySortByEnum } from '../enums/inquiry-sort.enum';

export class QueryInquiryDto extends BaseFilterDto {
  @ApiPropertyOptional({
    description: 'Search by name, email, phone, message, or address',
    example: 'rahul',
  })
  @IsOptional()
  @Transform(trimOptional)
  @IsString()
  @MaxLength(100)
  search?: string;

  @ApiPropertyOptional({
    description: 'Filter by inquiry status',
    enum: InquiryStatusEnum,
  })
  @IsOptional()
  @Transform(trimLowercase)
  @IsEnum(InquiryStatusEnum)
  status?: InquiryStatusEnum;

  @ApiPropertyOptional({
    description: 'Sort field',
    enum: InquirySortByEnum,
    default: InquirySortByEnum.CREATED_AT,
  })
  @IsOptional()
  @IsEnum(InquirySortByEnum)
  sortBy?: InquirySortByEnum = InquirySortByEnum.CREATED_AT;
}
