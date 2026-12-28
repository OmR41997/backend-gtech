import { trimLowercase } from '@common/utils/trim.util';
import { ApiPropertyOptional, PartialType } from '@nestjs/swagger';
import { Transform } from 'class-transformer';
import { IsEnum, IsOptional } from 'class-validator';
import { InquiryStatusEnum } from '../enums/inquiry.enum';
import { CreateInquiryDto } from './create-inquiry.dto';

export class UpdateInquiryDto extends PartialType(CreateInquiryDto) {
  @ApiPropertyOptional({
    description: 'Inquiry resolution status',
    enum: InquiryStatusEnum,
    example: InquiryStatusEnum.RESOLVED,
  })
  @IsOptional()
  @Transform(trimLowercase)
  @IsEnum(InquiryStatusEnum)
  status?: InquiryStatusEnum;
}
