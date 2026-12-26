import { trimCollapseSpaces, trimOptional } from '@common/utils/trim.util';
import { PermissionMatrixDto } from '@module/roles/dto/permission-matrix.dto';
import { PermissionScopeEnum } from '@module/roles/enums/permission-scope.enum';
import { ApiProperty, ApiPropertyOptional } from '@nestjs/swagger';
import { Transform, Type } from 'class-transformer';
import {
  ArrayNotEmpty,
  IsArray,
  IsNotEmpty,
  IsOptional,
  IsString,
  MaxLength,
  MinLength,
  ValidateNested,
} from 'class-validator';

export class CreatePolicyDto {
  @ApiProperty({ example: 'Catalog Management Package', maxLength: 100 })
  @Transform(trimCollapseSpaces)
  @IsString()
  @IsNotEmpty()
  @MinLength(2)
  @MaxLength(100)
  name!: string;

  @ApiPropertyOptional({
    example: 'Reusable RBAC policy bundle for managing catalog and parties.',
    maxLength: 500,
  })
  @IsOptional()
  @Transform(trimOptional)
  @IsString()
  @MaxLength(500)
  description?: string;

  @ApiProperty({
    type: () => PermissionMatrixDto,
    isArray: true,
    description: 'Reusable module-level permissions bundled in this policy.',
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
  @IsArray()
  @ArrayNotEmpty()
  @ValidateNested({ each: true })
  @Type(() => PermissionMatrixDto)
  permissions!: PermissionMatrixDto[];
}
