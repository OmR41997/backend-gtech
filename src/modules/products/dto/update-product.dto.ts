import { StatusEnum } from '@common/enums/status.enum';
import { trimLowercase } from '@common/utils/trim.util';
import { ApiPropertyOptional, PartialType } from '@nestjs/swagger';
import { Transform } from 'class-transformer';
import { IsEnum, IsOptional } from 'class-validator';
import { CreateProductDto } from './create-product.dto';

export class UpdateProductDto extends PartialType(CreateProductDto) {
  @ApiPropertyOptional({
    enum: StatusEnum,
    example: StatusEnum.ACTIVE,
  })
  @IsOptional()
  @Transform(trimLowercase)
  @IsEnum(StatusEnum)
  status?: StatusEnum;
}
