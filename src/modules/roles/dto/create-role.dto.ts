import { trimCollapseSpaces, trimLowercase } from '@common/utils/trim.util';
import { ApiProperty, ApiPropertyOptional } from '@nestjs/swagger';
import { Transform, Type } from 'class-transformer';
import {
  IsArray,
  IsEnum,
  IsNotEmpty,
  IsOptional,
  IsString,
  MaxLength,
  MinLength,
  ValidateNested,
} from 'class-validator';
import { PermissionScopeEnum } from '../enums/permission-scope.enum';
import { RoleCodeEnum } from '../enums/role.enum';
import { PermissionMatrixDto } from './permission-matrix.dto';

export class CreateRoleDto {
  @ApiProperty({
    enum: RoleCodeEnum,
    example: Object.values(RoleCodeEnum).join(' | '),
    description: 'Unique role code.',
  })
  @Transform(trimLowercase)
  @IsEnum(RoleCodeEnum)
  roleCode!: RoleCodeEnum;

  @ApiProperty({ example: 'Vendor', maxLength: 100 })
  @Transform(trimCollapseSpaces)
  @IsString()
  @IsNotEmpty()
  @MinLength(2)
  @MaxLength(100)
  name!: string;

  @ApiPropertyOptional({
    type: [String],
    description:
      'Optional reusable RBAC policy IDs (ObjectId or public POL ID) attached to this role.',
    example: ['POL-01HZY...'],
  })
  @IsOptional()
  @IsArray()
  @IsString({ each: true })
  @IsNotEmpty({ each: true })
  policyIds?: string[];

  @ApiPropertyOptional({
    type: () => PermissionMatrixDto,
    isArray: true,
    description: 'Module-level permissions assigned to this role.',
    example: [
      {
        module: 'parties',
        actions: ['create', 'read', 'update'],
        scope: PermissionScopeEnum.ORG,
      },
      {
        module: 'roles',
        actions: ['read'],
        scope: PermissionScopeEnum.OWN,
      },
    ],
  })
  @IsOptional()
  @IsArray()
  @ValidateNested({ each: true })
  @Type(() => PermissionMatrixDto)
  permissionMatrix?: PermissionMatrixDto[];
}
