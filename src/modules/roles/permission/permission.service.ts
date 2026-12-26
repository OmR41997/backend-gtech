import { ForbiddenException, Injectable } from '@nestjs/common';
import { InjectModel } from '@nestjs/mongoose';
import { Model, Types } from 'mongoose';
import { SCOPE_RANK } from '@common/constants/access-scope.constant';
import { CRUD_ACTIONS } from '@common/constants/crud-action.constant';
import { StatusEnum } from '@common/enums/status.enum';
import { Organization } from '../../organizations/schemas/organization.schema';
import { Party } from '../../parties/schemas/party.schema';
import { Policy } from '../../policies/schemas/policy.schema';
import { User } from '../../users/schemas/user.schema';
import { PermissionEffectEnum } from '../enums/permission-effect.enum';
import { PermissionScopeEnum } from '../enums/permission-scope.enum';
import { RoleCodeEnum } from '../enums/role.enum';
import { PermissionMatrix } from '../interfaces/role-permission.interface';
import { Role, RoleDocument } from '../schemas/role.schema';
import {
  ActiveAssignment,
  ResolveAccessOptions,
  ResolvedAccess,
} from './interfaces/permission.interface';

@Injectable()
export class PermissionService {
  constructor(
    @InjectModel(User.name) private readonly userModel: Model<User>,
    @InjectModel(Role.name) private readonly roleModel: Model<Role>,
    @InjectModel(Party.name) private readonly partyModel: Model<Party>,
    @InjectModel(Organization.name)
    private readonly organizationModel: Model<Organization>,
    @InjectModel(Policy.name) private readonly policyModel: Model<Policy>,
  ) {}

  async getActiveUserRoles(userId: string): Promise<ActiveAssignment[]> {
    const userObjectId = Types.ObjectId.isValid(userId)
      ? new Types.ObjectId(userId)
      : (await this.userModel.findOne({ id: userId }).select('_id').lean().exec())
          ?._id;
    if (!userObjectId) return [];

    const assignments = await this.userModel.aggregate<{
      organizationId?: Types.ObjectId;
      roles: RoleDocument;
      rolePolicies?: Array<{ permissions?: PermissionMatrix[] }>;
      orgPolicies?: Array<{ permissions?: PermissionMatrix[] }>;
    }>([
      { $match: { _id: userObjectId, status: StatusEnum.ACTIVE } },
      {
        $lookup: {
          from: this.roleModel.collection.name,
          let: { assignedRoleIds: '$roleId' },
          pipeline: [
            {
              $match: {
                status: StatusEnum.ACTIVE,
                $expr: { $in: ['$_id', { $ifNull: ['$$assignedRoleIds', []] }] },
              },
            },
          ],
          as: 'roles',
        },
      },
      {
        $lookup: {
          from: this.partyModel.collection.name,
          localField: 'partyId',
          foreignField: '_id',
          as: 'party',
        },
      },
      { $unwind: { path: '$party', preserveNullAndEmptyArrays: true } },
      {
        $lookup: {
          from: this.organizationModel.collection.name,
          localField: 'party.organizationId',
          foreignField: '_id',
          as: 'organization',
        },
      },
      { $unwind: { path: '$organization', preserveNullAndEmptyArrays: true } },
      { $unwind: '$roles' },
      {
        $lookup: {
          from: this.policyModel.collection.name,
          let: { rolePolicyIds: '$roles.policyIds' },
          pipeline: [
            {
              $match: {
                status: StatusEnum.ACTIVE,
                $expr: { $in: ['$_id', { $ifNull: ['$$rolePolicyIds', []] }] },
              },
            },
            { $project: { permissions: 1, _id: 0 } },
          ],
          as: 'rolePolicies',
        },
      },
      {
        $lookup: {
          from: this.policyModel.collection.name,
          let: { orgPolicyIds: '$organization.policyIds' },
          pipeline: [
            {
              $match: {
                status: StatusEnum.ACTIVE,
                $expr: { $in: ['$_id', { $ifNull: ['$$orgPolicyIds', []] }] },
              },
            },
            { $project: { permissions: 1, _id: 0 } },
          ],
          as: 'orgPolicies',
        },
      },
      {
        $project: {
          organizationId: '$party.organizationId',
          roles: 1,
          rolePolicies: 1,
          orgPolicies: 1,
          hasOrgPolicies: {
            $gt: [{ $size: { $ifNull: ['$organization.policyIds', []] } }, 0],
          },
        },
      },
    ]);

    return assignments.map(
      ({
        roles: role,
        organizationId,
        rolePolicies,
        orgPolicies,
        hasOrgPolicies,
      }: {
        roles: RoleDocument;
        organizationId?: Types.ObjectId;
        rolePolicies?: Array<{ permissions?: PermissionMatrix[] }>;
        orgPolicies?: Array<{ permissions?: PermissionMatrix[] }>;
        hasOrgPolicies?: boolean;
      }) => ({
        role,
        organizationId: organizationId?.toString(),
        rolePolicyPermissions: (rolePolicies ?? []).flatMap(
          (policy) => policy.permissions ?? [],
        ),
        organizationBoundary: hasOrgPolicies
          ? (orgPolicies ?? []).flatMap((policy) => policy.permissions ?? [])
          : undefined,
      }),
    );
  }

  async resolveAccess(options: ResolveAccessOptions): Promise<ResolvedAccess> {
    const activeAssignments = await this.getActiveUserRoles(options.userId);
    const superAdminAssignment = activeAssignments.find(
      ({ role }) => role.rolecode === RoleCodeEnum.SUPER_ADMIN,
    );
    const targetOrgId =
      options.requestedOrganizationId ?? options.activeOrganizationId;

    if (superAdminAssignment) {
      return {
        role: this.toRoleSummary(superAdminAssignment.role),
        organizationId: targetOrgId,
        permission: {
          module: options.module,
          actions: [...CRUD_ACTIONS],
          scope: PermissionScopeEnum.ALL,
        },
        isSuperAdmin: true,
      };
    }

    if (
      options.requestedOrganizationId &&
      !activeAssignments.some(
        ({ organizationId }) => organizationId === options.requestedOrganizationId,
      )
    ) {
      throw new ForbiddenException(
        'You do not have an active membership for the requested organization.',
      );
    }

    let candidates = activeAssignments;
    if (targetOrgId) {
      const orgAssignments = candidates.filter(
        ({ organizationId }) => organizationId === targetOrgId,
      );
      if (orgAssignments.length === 0 && options.activeOrganizationId) {
        throw new ForbiddenException(
          'Your active organization membership is no longer valid.',
        );
      }
      candidates = options.requestedOrganizationId
        ? orgAssignments
        : [
            ...orgAssignments,
            ...candidates.filter(({ organizationId }) => !organizationId),
          ];
    }

    if (options.activeRoleId) {
      candidates = candidates.filter(
        ({ role }) => role._id.toString() === options.activeRoleId,
      );
      if (!candidates.length) {
        throw new ForbiddenException(
          'Your active role assignment is no longer valid for this context.',
        );
      }
    }

    // AWS IAM evaluation order:
    // Explicit Deny -> Widest-Scope Explicit Allow (capped by Org Permissions Boundary if set) -> Implicit Deny.
    let bestMatch: ResolvedAccess | null = null;
    let bestScopeRank = -1;

    for (const assignment of candidates) {
      const effectiveEntries = [
        ...(assignment.rolePolicyPermissions ?? []),
        ...(assignment.role.permissionMatrix ?? []),
      ].filter(
        (entry) =>
          entry.module === options.module &&
          entry.actions.includes(options.action),
      );

      if (
        effectiveEntries.some(
          (entry) => entry.effect === PermissionEffectEnum.DENY,
        )
      ) {
        throw new ForbiddenException(
          `Access explicitly denied to ${options.action} ${options.module}.`,
        );
      }

      const boundary = assignment.organizationBoundary;
      let maxBoundaryScopeRank: number | null = null;
      if (boundary !== undefined) {
        const boundaryMatches = boundary.filter(
          (entry) =>
            entry.module === options.module &&
            entry.actions.includes(options.action),
        );
        if (
          boundaryMatches.some(
            (entry) => entry.effect === PermissionEffectEnum.DENY,
          )
        ) {
          throw new ForbiddenException(
            `Access explicitly denied by organization policy boundary to ${options.action} ${options.module}.`,
          );
        }
        maxBoundaryScopeRank = boundaryMatches.reduce(
          (max, entry) => Math.max(max, SCOPE_RANK[entry.scope] ?? 0),
          0,
        );
        if (maxBoundaryScopeRank === 0) {
          continue;
        }
      }

      for (const permission of effectiveEntries) {
        const rawRank = SCOPE_RANK[permission.scope] ?? 0;
        const effectiveRank =
          maxBoundaryScopeRank !== null
            ? Math.min(rawRank, maxBoundaryScopeRank)
            : rawRank;
        if (effectiveRank > bestScopeRank) {
          bestScopeRank = effectiveRank;
          const effectiveScope =
            maxBoundaryScopeRank !== null && rawRank > maxBoundaryScopeRank
              ? this.scopeFromRank(effectiveRank)
              : permission.scope;
          bestMatch = {
            role: this.toRoleSummary(assignment.role),
            organizationId: assignment.organizationId,
            permission:
              effectiveScope === permission.scope
                ? permission
                : { ...permission, scope: effectiveScope },
            isSuperAdmin: false,
          };
        }
      }
    }

    if (bestMatch) {
      return bestMatch;
    }

    throw new ForbiddenException(
      `You do not have permission to ${options.action} ${options.module}.`,
    );
  }

  private scopeFromRank(rank: number): PermissionScopeEnum {
    if (rank >= SCOPE_RANK[PermissionScopeEnum.ALL]) {
      return PermissionScopeEnum.ALL;
    }
    if (rank >= SCOPE_RANK[PermissionScopeEnum.ORG]) {
      return PermissionScopeEnum.ORG;
    }
    return PermissionScopeEnum.OWN;
  }

  private toRoleSummary(role: RoleDocument): ResolvedAccess['role'] {
    return {
      id: role._id.toString(),
      code: role.rolecode,
      name: role.name,
    };
  }
}
