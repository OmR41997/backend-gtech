import { trimCollapseSpaces, trimLowercase } from '@common/utils/trim.util';
import { RoleCodeEnum } from '@module/roles/enums/role.enum';
import { ApiProperty, ApiPropertyOptional } from '@nestjs/swagger';
import { Transform } from 'class-transformer';
import {
  IsEnum,
  IsNotEmpty,
  IsOptional,
  IsString,
  MaxLength,
  MinLength,
} from 'class-validator';

export class UserRoleInputDto {
  @ApiProperty({
    enum: RoleCodeEnum,
    example: RoleCodeEnum.VENDOR,
    description:
      'Role code to assign. Resolved or created behind the scenes without supplying a role ID.',
  })
  @Transform(trimLowercase)
  @IsEnum(RoleCodeEnum)
  roleCode!: RoleCodeEnum;

  @ApiPropertyOptional({
    example: 'Vendor',
    maxLength: 100,
    description:
      'Optional display name when creating a role that does not exist yet.',
  })
  @IsOptional()
  @Transform(trimCollapseSpaces)
  @IsString()
  @IsNotEmpty()
  @MinLength(2)
  @MaxLength(100)
  name?: string;
}
