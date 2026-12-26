import { ForbiddenException, NotFoundException } from '@nestjs/common';
import { ClientSession, Model, Types } from 'mongoose';
import {
  GLOBAL_ADMIN_ROLES,
  SCOPE_RANK,
} from '@common/constants/access-scope.constant';
import { ModuleEnum } from '@common/enums/module.enum';
import { StatusEnum } from '@common/enums/status.enum';
import { AccessContext } from '@common/interfaces/authenticated.interface';
import { RestrictedScope } from '@common/types/access-scope.type';
import { Policy } from '@module/policies/schemas/policy.schema';
import { PermissionEffectEnum } from '@module/roles/enums/permission-effect.enum';
import { PermissionScopeEnum } from '@module/roles/enums/permission-scope.enum';
import { RoleCodeEnum } from '@module/roles/enums/role.enum';
import { PermissionMatrix } from '@module/roles/interfaces/role-permission.interface';
import { Role } from '@module/roles/schemas/role.schema';

export function hasAllAccess(accessContext?: AccessContext): boolean {
  return (
    !accessContext ||
    (accessContext.role?.code !== undefined &&
      GLOBAL_ADMIN_ROLES.has(accessContext.role.code)) ||
    accessContext.permission.scope === PermissionScopeEnum.ALL
  );
}

export function getRestrictedScope(
  accessContext?: AccessContext,
): RestrictedScope | null {
  if (!accessContext || hasAllAccess(accessContext)) {
    return null;
  }

  const scope = accessContext.permission.scope;
  if (scope === PermissionScopeEnum.ORG || scope === PermissionScopeEnum.OWN) {
    return scope;
  }

  throw new ForbiddenException('Insufficient permission scope.');
}

export function getRequiredOrganizationScopeId(
  accessContext: AccessContext,
): Types.ObjectId {
  if (
    !accessContext.organizationId ||
    !Types.ObjectId.isValid(accessContext.organizationId)
  ) {
    throw new ForbiddenException(
      'Your account is not linked to an organization.',
    );
  }

  return new Types.ObjectId(accessContext.organizationId);
}

export function assertOrganizationScopeMatch(
  accessContext: AccessContext,
  targetOrganizationId: Types.ObjectId | string | undefined,
  resourceLabel: string,
): void {
  const orgId = getRequiredOrganizationScopeId(accessContext);
  if (
    !targetOrganizationId ||
    targetOrganizationId.toString() !== orgId.toString()
  ) {
    throw new ForbiddenException(
      `You do not have permission to access ${resourceLabel} outside your organization.`,
    );
  }
}

export function assertOwnScopeMatch(
  isOwner: boolean,
  resourceLabel: string,
): void {
  if (!isOwner) {
    throw new ForbiddenException(
      `You only have permission to access your own ${resourceLabel}.`,
    );
  }
}

export function assertCanManageRoleCode(
  roleCode: string,
  accessContext?: AccessContext,
  actionLabel = 'manage',
  blockNonAdminForAdminRoles = false,
): void {
  if (!accessContext) {
    return;
  }

  if (
    roleCode === RoleCodeEnum.SUPER_ADMIN &&
    accessContext.role?.code !== RoleCodeEnum.SUPER_ADMIN
  ) {
    throw new ForbiddenException(
      `Only a super-admin can ${actionLabel} the super-admin role.`,
    );
  }

  if (
    blockNonAdminForAdminRoles &&
    GLOBAL_ADMIN_ROLES.has(roleCode) &&
    (!accessContext.role?.code ||
      !GLOBAL_ADMIN_ROLES.has(accessContext.role.code))
  ) {
    throw new ForbiddenException(
      `Only an admin can ${actionLabel} an admin role.`,
    );
  }
}

export async function resolvePoliciesByIdsOrPublicIds(
  policyModel: Model<Policy>,
  identifiers: string[],
  session?: ClientSession,
): Promise<{ objectIds: Types.ObjectId[]; permissions: PermissionMatrix[] }> {
  const uniqueIds = Array.from(
    new Set(identifiers.map((id) => id.trim()).filter(Boolean)),
  );
  if (uniqueIds.length === 0) {
    return { objectIds: [], permissions: [] };
  }

  const options = session ? { session } : undefined;
  const objectIdValues: Types.ObjectId[] = [];
  const publicIds: string[] = [];

  for (const identifier of uniqueIds) {
    if (Types.ObjectId.isValid(identifier)) {
      objectIdValues.push(new Types.ObjectId(identifier));
    } else {
      publicIds.push(identifier);
    }
  }

  const conditions: Record<string, unknown>[] = [];
  if (objectIdValues.length > 0) {
    conditions.push({ _id: { $in: objectIdValues } });
  }
  if (publicIds.length > 0) {
    conditions.push({ id: { $in: publicIds } });
  }

  const policies = await policyModel
    .find({ $or: conditions }, null, options)
    .exec();

  const resolvedIds = new Set<string>();
  const objectIds: Types.ObjectId[] = [];
  const permissions: PermissionMatrix[] = [];

  for (const policy of policies) {
    resolvedIds.add(policy._id.toString());
    resolvedIds.add(policy.id);
    objectIds.push(policy._id);
    if (policy.status === StatusEnum.ACTIVE && policy.permissions?.length) {
      permissions.push(...policy.permissions);
    }
  }

  const missing = uniqueIds.filter((id) => !resolvedIds.has(id));
  if (missing.length > 0) {
    throw new NotFoundException(`Policy not found: ${missing.join(', ')}`);
  }

  return { objectIds, permissions };
}

export async function resolveEffectiveRoleMatrix(
  role: Pick<Role, 'policyIds' | 'permissionMatrix'>,
  policyModel?: Model<Policy>,
  session?: ClientSession,
): Promise<PermissionMatrix[]> {
  const inlineMatrix = role.permissionMatrix ?? [];
  if (!policyModel || !role.policyIds?.length) {
    return inlineMatrix;
  }

  const activePolicies = await policyModel
    .find(
      { _id: { $in: role.policyIds }, status: StatusEnum.ACTIVE },
      { permissions: 1 },
      session ? { session } : undefined,
    )
    .exec();

  const policyPermissions = activePolicies.flatMap(
    (policy) => policy.permissions ?? [],
  );
  return [...policyPermissions, ...inlineMatrix];
}

export async function resolveActorPermissionMatrix(
  roleModel: Model<Role>,
  accessContext: AccessContext,
  actorRoleIds?: Types.ObjectId[],
  session?: ClientSession,
  policyModel?: Model<Policy>,
): Promise<PermissionMatrix[]> {
  const options = session ? { session } : undefined;
  let roles: Role[] = [];

  if (
    accessContext.role?.id &&
    Types.ObjectId.isValid(accessContext.role.id)
  ) {
    const activeRole = await roleModel
      .findById(accessContext.role.id, null, options)
      .exec();
    if (activeRole) {
      roles = [activeRole];
    }
  } else if (actorRoleIds?.length) {
    roles = await roleModel
      .find(
        { _id: { $in: actorRoleIds }, status: StatusEnum.ACTIVE },
        null,
        options,
      )
      .exec();
  }

  if (roles.length === 0) {
    return [];
  }

  const inlineMatrix = roles.flatMap((role) => role.permissionMatrix ?? []);
  const policyIds = roles.flatMap((role) => role.policyIds ?? []);
  if (!policyModel || policyIds.length === 0) {
    return inlineMatrix;
  }

  const activePolicies = await policyModel
    .find(
      { _id: { $in: policyIds }, status: StatusEnum.ACTIVE },
      { permissions: 1 },
      options,
    )
    .exec();
  return [
    ...activePolicies.flatMap((policy) => policy.permissions ?? []),
    ...inlineMatrix,
  ];
}

export function assertMatrixWithinBoundary(
  requestedMatrix: PermissionMatrix[],
  actorMatrix: PermissionMatrix[],
): void {
  for (const entry of requestedMatrix) {
    if (entry.effect === PermissionEffectEnum.DENY) {
      continue;
    }

    const requestedModule = entry.module.trim().toLowerCase();
    const requestedRank = SCOPE_RANK[entry.scope] ?? 0;

    for (const action of entry.actions) {
      const normalizedAction = action.trim().toLowerCase();
      const isExplicitlyDenied = actorMatrix.some(
        (actorEntry) =>
          actorEntry.module.trim().toLowerCase() === requestedModule &&
          actorEntry.effect === PermissionEffectEnum.DENY &&
          actorEntry.actions.some(
            (actorAction) =>
              actorAction.trim().toLowerCase() === normalizedAction,
          ),
      );
      if (isExplicitlyDenied) {
        throw new ForbiddenException(
          `Cannot grant action "${normalizedAction}" on module "${requestedModule}" because it is denied to you.`,
        );
      }

      const maxAllowedRank = actorMatrix
        .filter(
          (actorEntry) =>
            actorEntry.module.trim().toLowerCase() === requestedModule &&
            actorEntry.effect !== PermissionEffectEnum.DENY &&
            actorEntry.actions.some(
              (actorAction) =>
                actorAction.trim().toLowerCase() === normalizedAction,
            ),
        )
        .reduce(
          (max, actorEntry) =>
            Math.max(max, SCOPE_RANK[actorEntry.scope] ?? 0),
          0,
        );

      if (maxAllowedRank === 0 || requestedRank > maxAllowedRank) {
        throw new ForbiddenException(
          `Cannot grant "${normalizedAction}" (${entry.scope}) on module "${requestedModule}" beyond your own permission boundary.`,
        );
      }
    }
  }
}

export function upsertPermissionEntry(
  matrix: PermissionMatrix[],
  nextEntry: PermissionMatrix,
): PermissionMatrix[] {
  const nextEffect = nextEntry.effect ?? PermissionEffectEnum.ALLOW;
  const filtered = matrix.filter(
    (entry) =>
      !(
        entry.module === nextEntry.module &&
        (entry.effect ?? PermissionEffectEnum.ALLOW) === nextEffect
      ),
  );
  return [...filtered, nextEntry];
}

export function removePermissionModule(
  matrix: PermissionMatrix[],
  module: ModuleEnum,
): { nextMatrix: PermissionMatrix[]; removedCount: number } {
  const nextMatrix = matrix.filter((entry) => entry.module !== module);
  return {
    nextMatrix,
    removedCount: matrix.length - nextMatrix.length,
  };
}
