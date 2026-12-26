import { OmitType } from '@nestjs/swagger';
import { PermissionMatrixDto } from './permission-matrix.dto';

export class UpsertModulePermissionDto extends OmitType(PermissionMatrixDto, [
  'module',
] as const) {}
