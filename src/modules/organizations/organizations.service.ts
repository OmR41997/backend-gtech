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
  assertOrganizationScopeMatch,
  assertOwnScopeMatch,
  getRequiredOrganizationScopeId,
  getRestrictedScope,
} from '@common/utils/access-scope.util';
import { findByIdOrPublicId } from '@common/utils/mongo-lookup.util';
import { runWithOptionalSession } from '@common/utils/mongo-session.util';
import { getChangedFields } from '@common/utils/mongo-update.util';
import { generatePublicId } from '@common/utils/public-id';
import { escapeRegex, slugify, slugifyCode } from '@common/utils/trim.util';
import {
  formatDuplicateKeyMessage,
  isDuplicateKeyError,
} from '@common/utils/uniqueness.util';
import { Party } from '@module/parties/schemas/party.schema';
import { PermissionScopeEnum } from '@module/roles/enums/permission-scope.enum';
import { RoleCodeEnum } from '@module/roles/enums/role.enum';
import { User } from '@module/users/schemas/user.schema';
import { CreateOrganizationDto } from './dto/create-organization.dto';
import { QueryOrganizationDto } from './dto/query-organization.dto';
import { UpdateOrganizationDto } from './dto/update-organization.dto';
import { OrganizationSortByEnum } from './enums/organization-sort.enum';
import {
  Organization,
  OrganizationDocument,
} from './schemas/organization.schema';

@Injectable()
export class OrganizationsService {
  constructor(
    @InjectModel(Organization.name)
    private readonly organizationModel: Model<Organization>,
    @InjectModel(User.name)
    private readonly userModel: Model<User>,
    @InjectModel(Party.name)
    private readonly partyModel: Model<Party>,
  ) {}

  async create(
    dto: CreateOrganizationDto,
    actorUserId: string,
    accessContext?: AccessContext,
  ) {
    const slug = slugify(dto.name);
    const code = dto.code ?? slugifyCode(dto.name);

    try {
      return await runWithOptionalSession(
        this.organizationModel,
        async (session) => {
          const options = session ? { session } : undefined;
          const ownerUser = await this.resolveUser(
            dto.userId ?? actorUserId,
            session,
          );
          const isDifferentOwner =
            ownerUser.id !== actorUserId &&
            ownerUser._id.toString() !== actorUserId;
          const isAdmin =
            accessContext?.role?.code !== undefined &&
            [RoleCodeEnum.SUPER_ADMIN, RoleCodeEnum.SUB_ADMIN].includes(
              accessContext.role.code as RoleCodeEnum,
            );

          if (isDifferentOwner && !isAdmin) {
            throw new ForbiddenException(
              'You do not have permission to create an organization for another user.',
            );
          }

          const existing = await this.organizationModel
            .findOne({ $or: [{ code }, { slug }] }, null, options)
            .exec();
          if (existing) {
            if (existing.slug === slug) {
              throw new ConflictException(
                `An organization with slug ${slug} already exists.`,
              );
            }
            throw new ConflictException(
              `An organization with code ${code} already exists.`,
            );
          }

          const [organization] = await this.organizationModel.create(
            [
              {
                id: generatePublicId('ORG'),
                name: dto.name,
                slug,
                code,
                type: dto.type,
                userId: ownerUser._id,
                status: isAdmin ? StatusEnum.ACTIVE : StatusEnum.INACTIVE,
              },
            ],
            options,
          );

          if (ownerUser.partyId) {
            await this.partyModel
              .findByIdAndUpdate(
                ownerUser.partyId,
                { $set: { organizationId: organization._id } },
                {
                  runValidators: true,
                  ...(session ? { session } : {}),
                },
              )
              .exec();
          }

          return organization;
        },
      );
    } catch (error) {
      if (isDuplicateKeyError(error)) {
        throw new ConflictException(
          formatDuplicateKeyMessage(
            error,
            `An organization with code ${code} or slug ${slug} already exists.`,
          ),
        );
      }
      throw error;
    }
  }

  async findAll(
    query: QueryOrganizationDto = {},
    accessContext?: AccessContext,
  ): Promise<{ data: Record<string, unknown>[]; meta: MetaResponse }> {
    const {
      page = 1,
      limit = 10,
      search,
      type,
      status,
      sortBy = OrganizationSortByEnum.NAME,
      orderBy = ORDER.ASC,
    } = query;

    const currentPage = Math.max(1, Number(page) || 1);
    const pageSize = Math.min(100, Math.max(1, Number(limit) || 10));
    const skip = (currentPage - 1) * pageSize;

    const filter: Record<string, unknown> = {};
    const listScope = getRestrictedScope(accessContext);
    if (accessContext && listScope === PermissionScopeEnum.ORG) {
      filter._id = getRequiredOrganizationScopeId(accessContext);
    } else if (accessContext && listScope === PermissionScopeEnum.OWN) {
      const actor = await this.resolveUser(accessContext.userId);
      filter.userId = actor._id;
    }
    if (type) filter.type = type;
    if (status) filter.status = status;
    if (search) {
      const regex = new RegExp(escapeRegex(search), 'i');
      filter.$or = [{ name: regex }, { slug: regex }, { code: regex }];
    }

    const allowedSortFields = Object.values(OrganizationSortByEnum);
    const safeSortBy = allowedSortFields.includes(sortBy)
      ? sortBy
      : OrganizationSortByEnum.NAME;
    const sortDirection = orderBy === ORDER.DESC ? -1 : 1;

    const [items, total] = await Promise.all([
      this.organizationModel
        .find(filter)
        .sort({ [safeSortBy]: sortDirection })
        .skip(skip)
        .limit(pageSize)
        .lean()
        .exec(),
      this.organizationModel.countDocuments(filter).exec(),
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
  ): Promise<OrganizationDocument> {
    const options = session ? { session } : undefined;
    const organization = Types.ObjectId.isValid(id)
      ? await this.organizationModel.findById(id, null, options).exec()
      : await this.organizationModel
          .findOne(
            {
              $or: [
                { id },
                { code: id.toUpperCase() },
                { slug: id.toLowerCase() },
              ],
            },
            null,
            options,
          )
          .exec();

    if (!organization) {
      throw new NotFoundException(`Organization with ID ${id} not found`);
    }

    const scope = getRestrictedScope(accessContext);
    if (accessContext && scope === PermissionScopeEnum.ORG) {
      assertOrganizationScopeMatch(
        accessContext,
        organization._id,
        'organizations',
      );
    } else if (accessContext && scope === PermissionScopeEnum.OWN) {
      const actor = await this.resolveUser(accessContext.userId, session);
      assertOwnScopeMatch(
        organization.userId.toString() === actor._id.toString(),
        'organization',
      );
    }

    return organization;
  }

  async update(
    id: string,
    dto: UpdateOrganizationDto,
  ): Promise<OrganizationDocument> {
    try {
      return await runWithOptionalSession(
        this.organizationModel,
        async (session) => {
          const options = session ? { session } : undefined;
          const organization = await this.findOne(id, session);
          const { policyIds: _policyIds, ...restDto } = dto;
          const updates = getChangedFields<Organization, Organization>(
            organization.toObject(),
            {
              ...restDto,
              slug: dto.name !== undefined ? slugify(dto.name) : undefined,
            },
          );

          if (Object.keys(updates).length === 0) {
            return organization;
          }

          if (updates.code) {
            const duplicate = await this.organizationModel
              .findOne(
                { code: updates.code, _id: { $ne: organization._id } },
                null,
                options,
              )
              .exec();
            if (duplicate) {
              throw new ConflictException(
                `An organization with code ${updates.code} already exists.`,
              );
            }
          }

          if (updates.slug) {
            const duplicateSlug = await this.organizationModel
              .findOne(
                { slug: updates.slug, _id: { $ne: organization._id } },
                null,
                options,
              )
              .exec();
            if (duplicateSlug) {
              throw new ConflictException(
                `An organization with slug ${updates.slug} already exists.`,
              );
            }
          }

          const updated = await this.organizationModel
            .findByIdAndUpdate(
              organization._id,
              { $set: updates },
              {
                returnDocument: 'after',
                runValidators: true,
                ...(session ? { session } : {}),
              },
            )
            .exec();

          if (!updated) {
            throw new NotFoundException(`Organization with ID ${id} not found`);
          }

          return updated;
        },
      );
    } catch (error) {
      if (isDuplicateKeyError(error)) {
        throw new ConflictException(formatDuplicateKeyMessage(error));
      }
      throw error;
    }
  }

  async remove(id: string): Promise<{ deleted: true; id: string }> {
    const organization = await this.findOne(id);
    await this.organizationModel.findByIdAndDelete(organization._id).exec();
    return { deleted: true, id: organization.id };
  }

  private async resolveUser(id: string, session?: ClientSession) {
    return findByIdOrPublicId(this.userModel, id, 'User', session);
  }
}
