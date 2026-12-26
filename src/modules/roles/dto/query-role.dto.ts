import { StatusEnum } from '@common/enums/status.enum';
import { trimLowercase, trimOptional } from '@common/utils/trim.util';
import { BaseFilterDto } from '@core/dto/base-filter.dto';
import { ApiPropertyOptional } from '@nestjs/swagger';
import { Transform } from 'class-transformer';
import { IsEnum, IsOptional, IsString, MaxLength } from 'class-validator';
import { RoleSortByEnum } from '../enums/role-sort.enum';
import { RoleCodeEnum } from '../enums/role.enum';

export class QueryRoleDto extends BaseFilterDto {
  @ApiPropertyOptional({
    description: 'Search by role name or code',
    example: 'vendor',
  })
  @IsOptional()
  @Transform(trimOptional)
  @IsString()
  @MaxLength(100)
  search?: string;

  @ApiPropertyOptional({
    description: 'Filter by role code',
    enum: RoleCodeEnum,
  })
  @IsOptional()
  @Transform(trimLowercase)
  @IsEnum(RoleCodeEnum)
  roleCode?: RoleCodeEnum;

  @ApiPropertyOptional({
    description: 'Filter by status',
    enum: StatusEnum,
  })
  @IsOptional()
  @Transform(trimLowercase)
  @IsEnum(StatusEnum)
  status?: StatusEnum;

  @ApiPropertyOptional({
    description: 'Sort field',
    enum: RoleSortByEnum,
    default: RoleSortByEnum.NAME,
  })
  @IsOptional()
  @IsEnum(RoleSortByEnum)
  sortBy?: RoleSortByEnum = RoleSortByEnum.NAME;
}
