import { PermissionScopeEnum } from '@module/roles/enums/permission-scope.enum';
import { RoleCodeEnum } from '@module/roles/enums/role.enum';

export const GLOBAL_ADMIN_ROLES: ReadonlySet<string> = new Set([
  RoleCodeEnum.SUPER_ADMIN,
  RoleCodeEnum.SUB_ADMIN,
]);

export const SCOPE_RANK: Record<PermissionScopeEnum, number> = {
  [PermissionScopeEnum.OWN]: 1,
  [PermissionScopeEnum.ORG]: 2,
  [PermissionScopeEnum.ALL]: 3,
};
