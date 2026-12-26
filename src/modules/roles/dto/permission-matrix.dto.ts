import { CRUD_ACTIONS } from '@common/constants/crud-action.constant';
import { ModuleEnum } from '@common/enums/module.enum';
import { type CrudAction } from '@common/types/crud-action.type';
import { toLowercaseArray, trimLowercase } from '@common/utils/trim.util';
import { ApiProperty, ApiPropertyOptional } from '@nestjs/swagger';
import { Transform } from 'class-transformer';
import {
  ArrayNotEmpty,
  IsArray,
  IsEnum,
  IsIn,
} from 'class-validator';
import { IsOptional } from 'class-validator';
import { PermissionEffectEnum } from '../enums/permission-effect.enum';
import { PermissionScopeEnum } from '../enums/permission-scope.enum';

export class PermissionMatrixDto {
  @ApiProperty({
    enum: ModuleEnum,
    description: 'Target module key.',
    example: ModuleEnum.PARTIES,
  })
  @Transform(trimLowercase)
  @IsEnum(ModuleEnum)
  module!: ModuleEnum;

  @ApiProperty({
    type: [String],
    isArray: true,
    enum: CRUD_ACTIONS,
    description: 'Allowed CRUD actions for the module.',
    example: ['create', 'read', 'update'],
  })
  @Transform(toLowercaseArray)
  @IsArray()
  @ArrayNotEmpty()
  @IsIn(CRUD_ACTIONS, { each: true })
  actions!: CrudAction[];

  @ApiProperty({
    enum: PermissionScopeEnum,
    description: 'Data access scope for the permission.',
    example: PermissionScopeEnum.ORG,
  })
  @Transform(trimLowercase)
  @IsEnum(PermissionScopeEnum)
  scope!: PermissionScopeEnum;

  @ApiPropertyOptional({
    enum: PermissionEffectEnum,
    default: PermissionEffectEnum.ALLOW,
    description:
      'Optional policy effect. Explicit deny always overrides allow across assigned roles.',
    example: PermissionEffectEnum.ALLOW,
  })
  @IsOptional()
  @Transform(trimLowercase)
  @IsEnum(PermissionEffectEnum)
  effect?: PermissionEffectEnum;
}
