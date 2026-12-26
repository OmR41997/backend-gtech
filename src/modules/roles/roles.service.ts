import {
  ConflictException,
  ForbiddenException,
  Injectable,
  NotFoundException,
} from '@nestjs/common';
import { InjectModel } from '@nestjs/mongoose';
import { ClientSession, Model, Types } from 'mongoose';
import { ModuleEnum } from '@common/enums/module.enum';
import { ORDER } from '@common/enums/order.enum';
import { StatusEnum } from '@common/enums/status.enum';
import { AccessContext } from '@common/interfaces/authenticated.interface';
import { MetaResponse } from '@common/interfaces/response-format.interface';
import {
  assertCanManageRoleCode,
  assertMatrixWithinBoundary,
  assertOwnScopeMatch,
  getRequiredOrganizationScopeId,
  getRestrictedScope,
  removePermissionModule,
  resolveActorPermissionMatrix,
  resolvePoliciesByIdsOrPublicIds,
  upsertPermissionEntry,
} from '@common/utils/access-scope.util';
import { findByIdOrPublicId } from '@common/utils/mongo-lookup.util';
import { runWithOptionalSession } from '@common/utils/mongo-session.util';
import { getChangedFields } from '@common/utils/mongo-update.util';
import { generatePublicId } from '@common/utils/public-id';
import { escapeRegex, slugify } from '@common/utils/trim.util';
import {
  formatDuplicateKeyMessage,
  isDuplicateKeyError,
} from '@common/utils/uniqueness.util';
import { Organization } from '@module/organizations/schemas/organization.schema';
import { Party } from '@module/parties/schemas/party.schema';
import { Policy } from '@module/policies/schemas/policy.schema';
import { User, UserDocument } from '@module/users/schemas/user.schema';
import { CreateRoleDto } from './dto/create-role.dto';
import { QueryRoleDto } from './dto/query-role.dto';
import { UpdateRoleDto } from './dto/update-role.dto';
import { UpsertModulePermissionDto } from './dto/upsert-module-permission.dto';
import { PermissionScopeEnum } from './enums/permission-scope.enum';
import { RoleCodeEnum } from './enums/role.enum';
import { RoleSortByEnum } from './enums/role-sort.enum';
import { PermissionMatrix } from './interfaces/role-permission.interface';
import { Role, RoleDocument } from './schemas/role.schema';

@Injectable()
export class RolesService {
  constructor(
    @InjectModel(Role.name)
    private readonly roleModel: Model<Role>,
    @InjectModel(User.name)
    private readonly userModel: Model<User>,
    @InjectModel(Organization.name)
    private readonly organizationModel: Model<Organization>,
    @InjectModel(Party.name)
    private readonly partyModel: Model<Party>,
    @InjectModel(Policy.name)
    private readonly policyModel: Model<Policy>,
  ) {}

  async create(
    dto: CreateRoleDto,
    actorUserId: string,
    accessContext?: AccessContext,
  ) {
    const slug = slugify(dto.name);

    try {
      return await runWithOptionalSession(this.roleModel, async (session) => {
        const options = session ? { session } : undefined;
        assertCanManageRoleCode(
          dto.roleCode,
          accessContext,
          'create, update, or delete',
        );
        const actorUser = await this.resolveUser(actorUserId, session);
        const resolvedPolicies = dto.policyIds?.length
          ? await resolvePoliciesByIdsOrPublicIds(
              this.policyModel,
              dto.policyIds,
              session,
            )
          : undefined;
        const effectiveMatrix = [
          ...(resolvedPolicies?.permissions ?? []),
          ...(dto.permissionMatrix ?? []),
        ];
        if (effectiveMatrix.length > 0) {
          await this.assertWithinPermissionBoundary(
            effectiveMatrix,
            actorUser,
            accessContext,
            session,
          );
        }
        const createdBy = await this.resolveCreatedBy(
          actorUser,
          accessContext,
          session,
        );

        const existingConditions: Record<string, unknown>[] = [
          { slug, createdBy },
        ];
        if (dto.roleCode === RoleCodeEnum.SUPER_ADMIN) {
          existingConditions.push({ rolecode: RoleCodeEnum.SUPER_ADMIN });
        }

        const existing = await this.roleModel
          .findOne({ $or: existingConditions }, null, options)
          .exec();
        if (existing) {
          if (
            existing.slug === slug &&
            existing.createdBy?.toString() === createdBy.toString()
          ) {
            throw new ConflictException(
              `A role with slug ${slug} already exists for this owner.`,
            );
          }
          throw new ConflictException(
            `A role with code ${dto.roleCode} already exists.`,
          );
        }

        const [role] = await this.roleModel.create(
          [
            {
              id: generatePublicId('ROLE'),
              rolecode: dto.roleCode,
              name: dto.name,
              slug,
              createdBy,
              ...(resolvedPolicies?.objectIds.length
                ? { policyIds: resolvedPolicies.objectIds }
                : {}),
              permissionMatrix: dto.permissionMatrix ?? [],
              status: StatusEnum.INACTIVE,
            },
          ],
          options,
        );
        return role;
      });
    } catch (error) {
      if (isDuplicateKeyError(error)) {
        throw new ConflictException(
          formatDuplicateKeyMessage(
            error,
            `A role with code ${dto.roleCode} or slug ${slug} already exists.`,
          ),
        );
      }
      throw error;
    }
  }

  async findAll(
    query: QueryRoleDto = {},
    accessContext?: AccessContext,
  ): Promise<{ data: Record<string, unknown>[]; meta: MetaResponse }> {
    const {
      page = 1,
      limit = 10,
      search,
      roleCode,
      status,
      sortBy = RoleSortByEnum.NAME,
      orderBy = ORDER.ASC,
    } = query;

    const currentPage = Math.max(1, Number(page) || 1);
    const pageSize = Math.min(100, Math.max(1, Number(limit) || 10));
    const skip = (currentPage - 1) * pageSize;

    const filter: Record<string, unknown> = {};
    const listScope = getRestrictedScope(accessContext);
    if (accessContext && listScope === PermissionScopeEnum.ORG) {
      const orgId = getRequiredOrganizationScopeId(accessContext);
      const organization = await this.resolveOrganizationById(orgId.toString());
      filter.createdBy = organization.userId;
    } else if (accessContext && listScope === PermissionScopeEnum.OWN) {
      const actorUser = await this.resolveUser(accessContext.userId);
      filter.$or = [{ createdBy: actorUser._id }, { userId: actorUser._id }];
    }
    if (roleCode) filter.rolecode = roleCode;
    if (status) filter.status = status;
    if (search) {
      const regex = new RegExp(escapeRegex(search), 'i');
      const searchConditions = [
        { name: regex },
        { slug: regex },
        { rolecode: regex },
      ];
      if (filter.$or) {
        filter.$and = [{ $or: filter.$or }, { $or: searchConditions }];
        delete filter.$or;
      } else {
        filter.$or = searchConditions;
      }
    }

    const allowedSortFields = Object.values(RoleSortByEnum);
    const safeSortBy = allowedSortFields.includes(sortBy)
      ? sortBy
      : RoleSortByEnum.NAME;
    const sortDirection = orderBy === ORDER.DESC ? -1 : 1;

    const [items, total] = await Promise.all([
      this.roleModel
        .find(filter)
        .sort({ [safeSortBy]: sortDirection })
        .skip(skip)
        .limit(pageSize)
        .lean()
        .exec(),
      this.roleModel.countDocuments(filter).exec(),
    ]);

    const totalPages = Math.ceil(total / pageSize);
    return {
      data: items as unknown as Record<string, unknown>[],
      meta: {
        total,
        page: currentPage,
        limit: pageSize,
        totalPages,
        hasNextPage: currentPage < totalPages,
        hasPrevPage: currentPage > 1,
      },
    };
  }

  async findOne(
    id: string,
    session?: ClientSession,
    accessContext?: AccessContext,
  ): Promise<RoleDocument> {
    const options = session ? { session } : undefined;
    const role = Types.ObjectId.isValid(id)
      ? await this.roleModel.findById(id, null, options).exec()
      : await this.roleModel
          .findOne(
            {
              $or: [
                { id },
                { rolecode: id.toLowerCase() },
                { slug: id.toLowerCase() },
              ],
            },
            null,
            options,
          )
          .exec();

    if (!role) {
      throw new NotFoundException(`Role with ID ${id} not found`);
    }

    await this.assertCanAccessRole(role, accessContext, session);
    return role;
  }

  async update(
    id: string,
    dto: UpdateRoleDto,
    accessContext?: AccessContext,
  ): Promise<RoleDocument> {
    try {
      return await runWithOptionalSession(this.roleModel, async (session) => {
        const options = session ? { session } : undefined;
        const role = await this.findOne(id, session, accessContext);
        assertCanManageRoleCode(
          role.rolecode,
          accessContext,
          'create, update, or delete',
        );
        const resolvedPolicies =
          dto.policyIds !== undefined
            ? await resolvePoliciesByIdsOrPublicIds(
                this.policyModel,
                dto.policyIds,
                session,
              )
            : undefined;
        const effectiveMatrix = [
          ...(resolvedPolicies?.permissions ?? []),
          ...(dto.permissionMatrix ?? []),
        ];
        if (effectiveMatrix.length > 0) {
          const actorUser = accessContext
            ? await this.resolveUser(accessContext.userId, session)
            : null;
          if (actorUser) {
            await this.assertWithinPermissionBoundary(
              effectiveMatrix,
              actorUser,
              accessContext,
              session,
            );
          }
        }
        const { policyIds: _policyIds, ...restDto } = dto;
        const updates = getChangedFields<Role, Role>(role.toObject(), {
          ...restDto,
          ...(resolvedPolicies ? { policyIds: resolvedPolicies.objectIds } : {}),
          slug: dto.name !== undefined ? slugify(dto.name) : undefined,
        });
        if (Object.keys(updates).length === 0) {
          return role;
        }

        if (updates.slug) {
          const duplicateSlug = await this.roleModel
            .findOne(
              {
                slug: updates.slug,
                createdBy: role.createdBy,
                _id: { $ne: role._id },
              },
              null,
              options,
            )
            .exec();
          if (duplicateSlug) {
            throw new ConflictException(
              `A role with slug ${updates.slug} already exists for this owner.`,
            );
          }
        }

        const updated = await this.roleModel
          .findByIdAndUpdate(
            role._id,
            { $set: updates },
            {
              returnDocument: 'after',
              runValidators: true,
              ...(session ? { session } : {}),
            },
          )
          .exec();

        if (!updated) {
          throw new NotFoundException(`Role with ID ${id} not found`);
        }

        return updated;
      });
    } catch (error) {
      if (isDuplicateKeyError(error)) {
        throw new ConflictException(formatDuplicateKeyMessage(error));
      }
      throw error;
    }
  }

  async remove(
    id: string,
    accessContext?: AccessContext,
  ): Promise<{ deleted: true; id: string }> {
    const role = await this.findOne(id, undefined, accessContext);
    assertCanManageRoleCode(
      role.rolecode,
      accessContext,
      'create, update, or delete',
    );
    await this.roleModel.findByIdAndDelete(role._id).exec();
    return { deleted: true, id: role.id };
  }

  async upsertModulePermission(
    id: string,
    module: ModuleEnum,
    dto: UpsertModulePermissionDto,
    accessContext?: AccessContext,
  ): Promise<RoleDocument> {
    return runWithOptionalSession(this.roleModel, async (session) => {
      const role = await this.findOne(id, session, accessContext);
      assertCanManageRoleCode(
        role.rolecode,
        accessContext,
        'create, update, or delete',
      );
      const entry: PermissionMatrix = { module, ...dto };
      if (accessContext) {
        const actorUser = await this.resolveUser(accessContext.userId, session);
        await this.assertWithinPermissionBoundary(
          [entry],
          actorUser,
          accessContext,
          session,
        );
      }

      const nextMatrix = upsertPermissionEntry(
        role.permissionMatrix ?? [],
        entry,
      );
      const updated = await this.roleModel
        .findByIdAndUpdate(
          role._id,
          { $set: { permissionMatrix: nextMatrix } },
          {
            returnDocument: 'after',
            runValidators: true,
            ...(session ? { session } : {}),
          },
        )
        .exec();

      if (!updated) {
        throw new NotFoundException(`Role with ID ${id} not found`);
      }
      return updated;
    });
  }

  async removeModulePermission(
    id: string,
    module: ModuleEnum,
    accessContext?: AccessContext,
  ): Promise<RoleDocument> {
    return runWithOptionalSession(this.roleModel, async (session) => {
      const role = await this.findOne(id, session, accessContext);
      assertCanManageRoleCode(
        role.rolecode,
        accessContext,
        'create, update, or delete',
      );
      const { nextMatrix, removedCount } = removePermissionModule(
        role.permissionMatrix ?? [],
        module,
      );
      if (removedCount === 0) {
        throw new NotFoundException(
          `Permission for module "${module}" not found on role ${id}`,
        );
      }

      const updated = await this.roleModel
        .findByIdAndUpdate(
          role._id,
          { $set: { permissionMatrix: nextMatrix } },
          {
            returnDocument: 'after',
            runValidators: true,
            ...(session ? { session } : {}),
          },
        )
        .exec();

      if (!updated) {
        throw new NotFoundException(`Role with ID ${id} not found`);
      }
      return updated;
    });
  }

  async attachPolicy(
    id: string,
    policyIdentifier: string,
    accessContext?: AccessContext,
  ): Promise<RoleDocument> {
    return runWithOptionalSession(this.roleModel, async (session) => {
      const role = await this.findOne(id, session, accessContext);
      assertCanManageRoleCode(
        role.rolecode,
        accessContext,
        'create, update, or delete',
      );
      const resolved = await resolvePoliciesByIdsOrPublicIds(
        this.policyModel,
        [policyIdentifier],
        session,
      );
      const [policyObjectId] = resolved.objectIds;
      if (resolved.permissions.length > 0 && accessContext) {
        const actorUser = await this.resolveUser(accessContext.userId, session);
        await this.assertWithinPermissionBoundary(
          resolved.permissions,
          actorUser,
          accessContext,
          session,
        );
      }

      const updated = await this.roleModel
        .findByIdAndUpdate(
          role._id,
          { $addToSet: { policyIds: policyObjectId } },
          {
            returnDocument: 'after',
            runValidators: true,
            ...(session ? { session } : {}),
          },
        )
        .exec();

      if (!updated) {
        throw new NotFoundException(`Role with ID ${id} not found`);
      }
      return updated;
    });
  }

  async detachPolicy(
    id: string,
    policyIdentifier: string,
    accessContext?: AccessContext,
  ): Promise<RoleDocument> {
    return runWithOptionalSession(this.roleModel, async (session) => {
      const role = await this.findOne(id, session, accessContext);
      assertCanManageRoleCode(
        role.rolecode,
        accessContext,
        'create, update, or delete',
      );
      const resolved = await resolvePoliciesByIdsOrPublicIds(
        this.policyModel,
        [policyIdentifier],
        session,
      );
      const [policyObjectId] = resolved.objectIds;
      const isAttached = (role.policyIds ?? []).some(
        (existingId) => existingId.toString() === policyObjectId.toString(),
      );
      if (!isAttached) {
        throw new NotFoundException(
          `Policy ${policyIdentifier} is not attached to role ${id}`,
        );
      }

      const updated = await this.roleModel
        .findByIdAndUpdate(
          role._id,
          { $pull: { policyIds: policyObjectId } },
          {
            returnDocument: 'after',
            runValidators: true,
            ...(session ? { session } : {}),
          },
        )
        .exec();

      if (!updated) {
        throw new NotFoundException(`Role with ID ${id} not found`);
      }
      return updated;
    });
  }

  private async assertCanAccessRole(
    role: Role,
    accessContext?: AccessContext,
    session?: ClientSession,
  ): Promise<void> {
    const scope = getRestrictedScope(accessContext);
    if (!accessContext || !scope) {
      return;
    }

    if (scope === PermissionScopeEnum.ORG) {
      const orgId = getRequiredOrganizationScopeId(accessContext);
      const organization = await this.resolveOrganizationById(
        orgId.toString(),
        session,
      );
      if (role.createdBy?.toString() !== organization.userId.toString()) {
        throw new ForbiddenException(
          'You do not have permission to access roles outside your organization.',
        );
      }
      return;
    }

    const actorUser = await this.resolveUser(accessContext.userId, session);
    assertOwnScopeMatch(
      role.createdBy?.toString() === actorUser._id.toString() ||
        role.userId?.toString() === actorUser._id.toString(),
      'role',
    );
  }

  private async assertWithinPermissionBoundary(
    requestedMatrix: PermissionMatrix[],
    actorUser: UserDocument,
    accessContext?: AccessContext,
    session?: ClientSession,
  ): Promise<void> {
    if (
      !accessContext ||
      accessContext.role?.code === RoleCodeEnum.SUPER_ADMIN
    ) {
      return;
    }

    const actorMatrix = await resolveActorPermissionMatrix(
      this.roleModel,
      accessContext,
      actorUser.roleId,
      session,
      this.policyModel,
    );
    assertMatrixWithinBoundary(requestedMatrix, actorMatrix);
  }

  private async resolveUser(id: string, session?: ClientSession) {
    return findByIdOrPublicId(this.userModel, id, 'User', session);
  }

  private async resolveCreatedBy(
    actorUser: UserDocument,
    accessContext?: AccessContext,
    session?: ClientSession,
  ): Promise<Types.ObjectId> {
    const options = session ? { session } : undefined;
    const effectiveOrgId =
      accessContext?.organizationId ??
      (await this.resolveUserOrganizationId(actorUser, session));
    const organization = effectiveOrgId
      ? await this.resolveOrganizationById(effectiveOrgId, session)
      : null;

    if (organization) {
      return organization.userId;
    }

    const creatorRoleId =
      accessContext?.role?.id ?? actorUser.roleId?.[0]?.toString();
    const creatorRole =
      creatorRoleId && Types.ObjectId.isValid(creatorRoleId)
        ? await this.roleModel.findById(creatorRoleId, null, options).exec()
        : null;

    if (creatorRole) {
      return creatorRole.createdBy ?? creatorRole.userId ?? actorUser._id;
    }

    return actorUser._id;
  }

  private async resolveUserOrganizationId(
    actorUser: UserDocument,
    session?: ClientSession,
  ): Promise<string | undefined> {
    if (!actorUser.partyId) {
      return undefined;
    }
    const party = await this.partyModel
      .findById(
        actorUser.partyId,
        { organizationId: 1 },
        session ? { session } : undefined,
      )
      .exec();
    return party?.organizationId?.toString();
  }

  private async resolveOrganizationById(
    id: string,
    session?: ClientSession,
  ) {
    return findByIdOrPublicId(
      this.organizationModel,
      id,
      'Organization',
      session,
    );
  }
}
