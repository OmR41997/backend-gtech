import {
  ConflictException,
  ForbiddenException,
  Injectable,
  NotFoundException,
} from '@nestjs/common';
import { InjectModel } from '@nestjs/mongoose';
import { ClientSession, Model, Types } from 'mongoose';
import { ORDER } from '@common/enums/order.enum';
import { StatusEnum } from '@common/enums/status.enum';
import { AccessContext } from '@common/interfaces/authenticated.interface';
import { MetaResponse } from '@common/interfaces/response-format.interface';
import {
  assertMatrixWithinBoundary,
  assertOwnScopeMatch,
  getRequiredOrganizationScopeId,
  getRestrictedScope,
  removePermissionModule,
  resolveActorPermissionMatrix,
  upsertPermissionEntry,
} from '@common/utils/access-scope.util';
import { ModuleEnum } from '@common/enums/module.enum';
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
import { PermissionScopeEnum } from '@module/roles/enums/permission-scope.enum';
import { UpsertModulePermissionDto } from '@module/roles/dto/upsert-module-permission.dto';
import { RoleCodeEnum } from '@module/roles/enums/role.enum';
import { PermissionMatrix } from '@module/roles/interfaces/role-permission.interface';
import { Role } from '@module/roles/schemas/role.schema';
import { User, UserDocument } from '@module/users/schemas/user.schema';
import { CreatePolicyDto } from './dto/create-policy.dto';
import { QueryPolicyDto } from './dto/query-policy.dto';
import { UpdatePolicyDto } from './dto/update-policy.dto';
import { PolicySortByEnum } from './enums/policy-sort.enum';
import { Policy, PolicyDocument } from './schemas/policy.schema';

@Injectable()
export class PoliciesService {
  constructor(
    @InjectModel(Policy.name)
    private readonly policyModel: Model<Policy>,
    @InjectModel(Role.name)
    private readonly roleModel: Model<Role>,
    @InjectModel(Organization.name)
    private readonly organizationModel: Model<Organization>,
    @InjectModel(Party.name)
    private readonly partyModel: Model<Party>,
    @InjectModel(User.name)
    private readonly userModel: Model<User>,
  ) {}

  async create(
    dto: CreatePolicyDto,
    actorUserId: string,
    accessContext?: AccessContext,
  ): Promise<PolicyDocument> {
    const slug = slugify(dto.name);

    try {
      return await runWithOptionalSession(this.policyModel, async (session) => {
        const options = session ? { session } : undefined;
        const actorUser = await findByIdOrPublicId(
          this.userModel,
          actorUserId,
          'User',
          session,
        );
        await this.assertWithinPermissionBoundary(
          dto.permissions,
          actorUser,
          accessContext,
          session,
        );
        const createdBy = await this.resolveCreatedBy(
          actorUser,
          accessContext,
          session,
        );

        const existing = await this.policyModel
          .findOne({ slug, createdBy }, null, options)
          .exec();
        if (existing) {
          throw new ConflictException(
            `A policy with slug ${slug} already exists for this owner.`,
          );
        }

        const [policy] = await this.policyModel.create(
          [
            {
              id: generatePublicId('POL'),
              name: dto.name,
              slug,
              ...(dto.description ? { description: dto.description } : {}),
              permissions: dto.permissions,
              createdBy,
              status: StatusEnum.INACTIVE,
            },
          ],
          options,
        );
        return policy;
      });
    } catch (error) {
      if (isDuplicateKeyError(error)) {
        throw new ConflictException(
          formatDuplicateKeyMessage(
            error,
            `A policy with slug ${slug} already exists for this owner.`,
          ),
        );
      }
      throw error;
    }
  }

  async findAll(
    query: QueryPolicyDto = {},
    accessContext?: AccessContext,
  ): Promise<{ data: Record<string, unknown>[]; meta: MetaResponse }> {
    const {
      page = 1,
      limit = 10,
      search,
      status,
      sortBy = PolicySortByEnum.NAME,
      orderBy = ORDER.ASC,
    } = query;

    const currentPage = Math.max(1, Number(page) || 1);
    const pageSize = Math.min(100, Math.max(1, Number(limit) || 10));
    const skip = (currentPage - 1) * pageSize;

    const filter: Record<string, unknown> = {};
    const listScope = getRestrictedScope(accessContext);
    if (accessContext && listScope === PermissionScopeEnum.ORG) {
      const orgId = getRequiredOrganizationScopeId(accessContext);
      const organization = await findByIdOrPublicId(
        this.organizationModel,
        orgId.toString(),
        'Organization',
      );
      filter.createdBy = organization.userId;
    } else if (accessContext && listScope === PermissionScopeEnum.OWN) {
      const actorUser = await findByIdOrPublicId(
        this.userModel,
        accessContext.userId,
        'User',
      );
      filter.createdBy = actorUser._id;
    }
    if (status) filter.status = status;
    if (search) {
      const regex = new RegExp(escapeRegex(search), 'i');
      filter.$or = [{ name: regex }, { slug: regex }, { description: regex }];
    }

    const allowedSortFields = Object.values(PolicySortByEnum);
    const safeSortBy = allowedSortFields.includes(sortBy)
      ? sortBy
      : PolicySortByEnum.NAME;
    const sortDirection = orderBy === ORDER.DESC ? -1 : 1;

    const [items, total] = await Promise.all([
      this.policyModel
        .find(filter)
        .sort({ [safeSortBy]: sortDirection })
        .skip(skip)
        .limit(pageSize)
        .lean()
        .exec(),
      this.policyModel.countDocuments(filter).exec(),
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
  ): Promise<PolicyDocument> {
    const options = session ? { session } : undefined;
    const policy = Types.ObjectId.isValid(id)
      ? await this.policyModel.findById(id, null, options).exec()
      : await this.policyModel
          .findOne({ $or: [{ id }, { slug: id.toLowerCase() }] }, null, options)
          .exec();

    if (!policy) {
      throw new NotFoundException(`Policy with ID ${id} not found`);
    }

    await this.assertCanAccessPolicy(policy, accessContext, session);
    return policy;
  }

  async update(
    id: string,
    dto: UpdatePolicyDto,
    accessContext?: AccessContext,
  ): Promise<PolicyDocument> {
    try {
      return await runWithOptionalSession(this.policyModel, async (session) => {
        const options = session ? { session } : undefined;
        const policy = await this.findOne(id, session, accessContext);
        if (dto.permissions?.length && accessContext) {
          const actorUser = await findByIdOrPublicId(
            this.userModel,
            accessContext.userId,
            'User',
            session,
          );
          await this.assertWithinPermissionBoundary(
            dto.permissions,
            actorUser,
            accessContext,
            session,
          );
        }

        const updates = getChangedFields<Policy, Policy>(policy.toObject(), {
          ...dto,
          slug: dto.name !== undefined ? slugify(dto.name) : undefined,
        });
        if (Object.keys(updates).length === 0) {
          return policy;
        }

        if (updates.slug) {
          const duplicateSlug = await this.policyModel
            .findOne(
              {
                slug: updates.slug,
                createdBy: policy.createdBy,
                _id: { $ne: policy._id },
              },
              null,
              options,
            )
            .exec();
          if (duplicateSlug) {
            throw new ConflictException(
              `A policy with slug ${updates.slug} already exists for this owner.`,
            );
          }
        }

        const updated = await this.policyModel
          .findByIdAndUpdate(
            policy._id,
            { $set: updates },
            {
              returnDocument: 'after',
              runValidators: true,
              ...(session ? { session } : {}),
            },
          )
          .exec();

        if (!updated) {
          throw new NotFoundException(`Policy with ID ${id} not found`);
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
    return runWithOptionalSession(this.policyModel, async (session) => {
      const options = session ? { session } : undefined;
      const policy = await this.findOne(id, session, accessContext);
      // Detach sequentially from roles and organizations so writes never race on the session.
      await this.roleModel
        .updateMany(
          { policyIds: policy._id },
          { $pull: { policyIds: policy._id } },
          options,
        )
        .exec();
      await this.organizationModel
        .updateMany(
          { policyIds: policy._id },
          { $pull: { policyIds: policy._id } },
          options,
        )
        .exec();
      await this.policyModel.findByIdAndDelete(policy._id, options).exec();
      return { deleted: true as const, id: policy.id };
    });
  }

  async upsertModulePermission(
    id: string,
    module: ModuleEnum,
    dto: UpsertModulePermissionDto,
    accessContext?: AccessContext,
  ): Promise<PolicyDocument> {
    return runWithOptionalSession(this.policyModel, async (session) => {
      const policy = await this.findOne(id, session, accessContext);
      const entry: PermissionMatrix = { module, ...dto };
      if (accessContext) {
        const actorUser = await findByIdOrPublicId(
          this.userModel,
          accessContext.userId,
          'User',
          session,
        );
        await this.assertWithinPermissionBoundary(
          [entry],
          actorUser,
          accessContext,
          session,
        );
      }

      const nextPermissions = upsertPermissionEntry(
        policy.permissions ?? [],
        entry,
      );
      const updated = await this.policyModel
        .findByIdAndUpdate(
          policy._id,
          { $set: { permissions: nextPermissions } },
          {
            returnDocument: 'after',
            runValidators: true,
            ...(session ? { session } : {}),
          },
        )
        .exec();

      if (!updated) {
        throw new NotFoundException(`Policy with ID ${id} not found`);
      }
      return updated;
    });
  }

  async removeModulePermission(
    id: string,
    module: ModuleEnum,
    accessContext?: AccessContext,
  ): Promise<PolicyDocument> {
    return runWithOptionalSession(this.policyModel, async (session) => {
      const policy = await this.findOne(id, session, accessContext);
      const { nextMatrix, removedCount } = removePermissionModule(
        policy.permissions ?? [],
        module,
      );
      if (removedCount === 0) {
        throw new NotFoundException(
          `Permission for module "${module}" not found on policy ${id}`,
        );
      }

      const updated = await this.policyModel
        .findByIdAndUpdate(
          policy._id,
          { $set: { permissions: nextMatrix } },
          {
            returnDocument: 'after',
            runValidators: true,
            ...(session ? { session } : {}),
          },
        )
        .exec();

      if (!updated) {
        throw new NotFoundException(`Policy with ID ${id} not found`);
      }
      return updated;
    });
  }

  private async assertCanAccessPolicy(
    policy: Policy,
    accessContext?: AccessContext,
    session?: ClientSession,
  ): Promise<void> {
    const scope = getRestrictedScope(accessContext);
    if (!accessContext || !scope) {
      return;
    }

    if (scope === PermissionScopeEnum.ORG) {
      const orgId = getRequiredOrganizationScopeId(accessContext);
      const organization = await findByIdOrPublicId(
        this.organizationModel,
        orgId.toString(),
        'Organization',
        session,
      );
      if (policy.createdBy?.toString() !== organization.userId.toString()) {
        throw new ForbiddenException(
          'You do not have permission to access policies outside your organization.',
        );
      }
      return;
    }

    const actorUser = await findByIdOrPublicId(
      this.userModel,
      accessContext.userId,
      'User',
      session,
    );
    assertOwnScopeMatch(
      policy.createdBy?.toString() === actorUser._id.toString(),
      'policy',
    );
  }

  private async assertWithinPermissionBoundary(
    requestedPermissions: PermissionMatrix[],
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
    assertMatrixWithinBoundary(requestedPermissions, actorMatrix);
  }

  private async resolveCreatedBy(
    actorUser: UserDocument,
    accessContext?: AccessContext,
    session?: ClientSession,
  ): Promise<Types.ObjectId> {
    const options = session ? { session } : undefined;
    let effectiveOrgId = accessContext?.organizationId;
    if (!effectiveOrgId && actorUser.partyId) {
      const party = await this.partyModel
        .findById(actorUser.partyId, { organizationId: 1 }, options)
        .exec();
      effectiveOrgId = party?.organizationId?.toString();
    }

    if (effectiveOrgId) {
      const organization = await findByIdOrPublicId(
        this.organizationModel,
        effectiveOrgId,
        'Organization',
        session,
      );
      return organization.userId;
    }

    return actorUser._id;
  }
}
