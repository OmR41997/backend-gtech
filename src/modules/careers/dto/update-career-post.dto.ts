import { trimLowercase } from '@common/utils/trim.util';
import { ApiPropertyOptional, PartialType } from '@nestjs/swagger';
import { Transform } from 'class-transformer';
import { IsEnum, IsOptional } from 'class-validator';
import { CareerStatusEnum } from '../enums/career.enum';
import { CreateCareerPostDto } from './create-post.dto';

export class UpdateCareerPostDto extends PartialType(CreateCareerPostDto) {
  @ApiPropertyOptional({
    enum: CareerStatusEnum,
    example: CareerStatusEnum.PUBLISHED,
  })
  @IsOptional()
  @Transform(trimLowercase)
  @IsEnum(CareerStatusEnum)
  status?: CareerStatusEnum;
}
