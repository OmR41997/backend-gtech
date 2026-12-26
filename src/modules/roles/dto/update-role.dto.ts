import { StatusEnum } from '@common/enums/status.enum';
import { trimLowercase } from '@common/utils/trim.util';
import { ApiPropertyOptional, OmitType, PartialType } from '@nestjs/swagger';
import { Transform } from 'class-transformer';
import { IsEnum, IsOptional } from 'class-validator';
import { CreateRoleDto } from './create-role.dto';

export class UpdateRoleDto extends PartialType(
  OmitType(CreateRoleDto, ['roleCode'] as const),
) {
  @ApiPropertyOptional({
    enum: StatusEnum,
    example: StatusEnum.ACTIVE,
  })
  @IsOptional()
  @Transform(trimLowercase)
  @IsEnum(StatusEnum)
  status?: StatusEnum;
}
