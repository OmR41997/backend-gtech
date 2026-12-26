import { ModuleEnum } from '@common/enums/module.enum';
import { CrudAction } from '@common/types/crud-action.type';
import { PermissionMatrix } from '@module/roles/interfaces/role-permission.interface';
import { RoleDocument } from '@module/roles/schemas/role.schema';

export interface ResolvedAccess {
  role: { id: string; code: string; name: string };
  organizationId?: string;
  permission: PermissionMatrix;
  isSuperAdmin: boolean;
}

export interface ResolveAccessOptions {
  userId: string;
  module: ModuleEnum;
  action: CrudAction;
  activeRoleId?: string;
  activeOrganizationId?: string;
  requestedOrganizationId?: string;
}

export interface ActiveAssignment {
  role: RoleDocument;
  organizationId?: string;
  rolePolicyPermissions?: PermissionMatrix[];
  organizationBoundary?: PermissionMatrix[];
}
