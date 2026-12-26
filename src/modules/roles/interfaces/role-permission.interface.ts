import { ModuleEnum } from '@common/enums/module.enum';
import { CrudAction } from '@common/types/crud-action.type';
import { PermissionEffectEnum } from '../enums/permission-effect.enum';
import { PermissionScopeEnum } from '../enums/permission-scope.enum';

export interface PermissionMatrix {
  module: ModuleEnum;
  actions: CrudAction[];
  scope: PermissionScopeEnum;
  effect?: PermissionEffectEnum;
}
