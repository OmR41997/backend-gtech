import { trimString } from '@common/utils/trim.util';
import { ApiProperty } from '@nestjs/swagger';
import { Transform } from 'class-transformer';
import {
  ArrayNotEmpty,
  ArrayUnique,
  IsArray,
  IsNotEmpty,
  IsString,
  MaxLength,
} from 'class-validator';

export class AssignUserRoleDto {
  @ApiProperty({
    example: 'ROLE-01ABC...',
    description:
      'Existing role identifier (Mongo ObjectId, public ROLE ID, role code, or slug).',
    maxLength: 100,
  })
  @Transform(trimString)
  @IsString()
  @IsNotEmpty()
  @MaxLength(100)
  roleId!: string;
}

export class ReassignUserRolesDto {
  @ApiProperty({
    type: [String],
    example: ['ROLE-01ABC...', 'sub-vendor'],
    description:
      'Existing role identifiers (Mongo ObjectId, public ROLE ID, role code, or slug) that replace the user’s current roles.',
  })
  @Transform(({ value }: { value: unknown }) =>
    Array.isArray(value)
      ? value.map((item) => (typeof item === 'string' ? item.trim() : item))
      : value,
  )
  @IsArray()
  @ArrayNotEmpty()
  @ArrayUnique()
  @IsString({ each: true })
  @IsNotEmpty({ each: true })
  @MaxLength(100, { each: true })
  roleIds!: string[];
}
