import { trimLowercase } from '@common/utils/trim.util';
import { ApiPropertyOptional, PartialType } from '@nestjs/swagger';
import { Transform } from 'class-transformer';
import { IsEnum, IsOptional } from 'class-validator';
import { CareerApplicationStatusEnum } from '../enums/career.enum';
import { CreateCareerApplicationDto } from './create-career-application.dto';

export class UpdateCareerApplicationDto extends PartialType(
  CreateCareerApplicationDto,
) {
  @ApiPropertyOptional({
    description: 'Application review status',
    example: CareerApplicationStatusEnum.SHORTLISTED,
    enum: CareerApplicationStatusEnum,
  })
  @IsOptional()
  @Transform(trimLowercase)
  @IsEnum(CareerApplicationStatusEnum)
  status?: CareerApplicationStatusEnum;
}
