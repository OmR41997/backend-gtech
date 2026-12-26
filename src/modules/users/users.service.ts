import {
  BadRequestException,
  ConflictException,
  ForbiddenException,
  Injectable,
  NotFoundException,
} from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { InjectModel } from '@nestjs/mongoose';
import * as bcrypt from 'bcrypt';
import { ClientSession, Model, Types } from 'mongoose';
import { ORDER } from '@common/enums/order.enum';
import { StatusEnum } from '@common/enums/status.enum';
import { AccessContext } from '@common/interfaces/authenticated.interface';
import { MetaResponse } from '@common/interfaces/response-format.interface';
import { UserWithParty } from '@common/types/user-with-party.type';
import {
  assertCanManageRoleCode,
  assertMatrixWithinBoundary,
  assertOrganizationScopeMatch,
  assertOwnScopeMatch,
  getRequiredOrganizationScopeId,
  getRestrictedScope,
  hasAllAccess,
  resolveActorPermissionMatrix,
  resolveEffectiveRoleMatrix,
  resolvePoliciesByIdsOrPublicIds,
} from '@common/utils/access-scope.util';
import {
  findByIdOrPublicId,
  findScopedByIdOrPublicId,
} from '@common/utils/mongo-lookup.util';
import {
  decryptSensitiveValue,
  encryptSensitiveValue,
  extractLast4,
} from '@common/utils/crypto.util';
import { runWithOptionalSession } from '@common/utils/mongo-session.util';
import { getChangedFields } from '@common/utils/mongo-update.util';
import { generatePublicId } from '@common/utils/public-id';
import {
  escapeRegex,
  formatCodeAsName,
  slugify,
  slugifyCode,
} from '@common/utils/trim.util';
import {
  assertUniqueAddresses,
  assertUniqueBankAccounts,
  assertUniqueContacts,
  assertUniqueDocuments,
  formatDuplicateKeyMessage,
  isDuplicateKeyError,
} from '@common/utils/uniqueness.util';
import { Organization } from '../organizations/schemas/organization.schema';
import { ProfileResourceEnum } from '../auth/enums/profile-resource.enum';
import { UpdateAddressDto } from '../parties/dto/update-address.dto';
import { UpdateBankAccountDto } from '../parties/dto/update-bank-account.dto';
import { UpdateContactDto } from '../parties/dto/update-contact.dto';
import { UpdateDocDto } from '../parties/dto/update-doc.dto';
import {
  BankAccountTypeEnum,
  BankVerificationStatusEnum,
} from '../parties/enums/bank.enum';
import {
  BusinessDocumentTypeEnum,
  DocumentVerificationStatusEnum,
} from '../parties/enums/document.enum';
import { ContactTypeEnum, PartyTypeEnum } from '../parties/enums/party.enum';
import { Address } from '../parties/schemas/address.schema';
import { BankAccount } from '../parties/schemas/bank-account.schema';
import { Contact } from '../parties/schemas/contact.schema';
import { Doc } from '../parties/schemas/doc.schema';
import { Party } from '../parties/schemas/party.schema';
import { Policy } from '../policies/schemas/policy.schema';
import { PermissionScopeEnum } from '../roles/enums/permission-scope.enum';
import { RoleCodeEnum } from '../roles/enums/role.enum';
import { Role } from '../roles/schemas/role.schema';
import {
  AssignUserRoleDto,
  ReassignUserRolesDto,
} from './dto/assign-user-role.dto';
import { CreateUserDto } from './dto/create-user.dto';
import { QueryUserDto } from './dto/query-user.dto';
import { UpdateUserDto } from './dto/update-user.dto';
import { UserRoleInputDto } from './dto/user-role-input.dto';
import { UserSortByEnum } from './enums/user-sort.enum';
import { User, UserDocument } from './schemas/user.schema';
import { CreateUserOptions } from './interfaces/user.interface';

@Injectable()
export class UsersService {
  private readonly bcryptSaltRounds: number;

  constructor(
    @InjectModel(User.name)
    private readonly usersModel: Model<User>,
    @InjectModel(Role.name)
    private readonly rolesModel: Model<Role>,
    @InjectModel(Party.name)
    private readonly partiesModel: Model<Party>,
    @InjectModel(Organization.name)
    private readonly organizationsModel: Model<Organization>,
    @InjectModel(Address.name)
    private readonly addressesModel: Model<Address>,
    @InjectModel(Contact.name)
    private readonly contactsModel: Model<Contact>,
    @InjectModel(BankAccount.name)
    private readonly bankAccountsModel: Model<BankAccount>,
    @InjectModel(Doc.name)
    private readonly docsModel: Model<Doc>,
    @InjectModel(Policy.name)
    private readonly policyModel: Model<Policy>,
    configService: ConfigService,
  ) {
    this.bcryptSaltRounds =
      configService.getOrThrow<number>('bcrypt.saltRounds');
  }

  async findRoleByCode(
    roleCode: string,
    assignedRoleIds?: Array<Types.ObjectId | string>,
  ) {
    const filter: Record<string, unknown> = {
      rolecode: roleCode.trim().toLowerCase(),
    };
    if (assignedRoleIds) {
      const objectIds = assignedRoleIds
        .map((roleId) => roleId?.toString())
        .filter((id): id is string => Boolean(id) && Types.ObjectId.isValid(id))
        .map((id) => new Types.ObjectId(id));
      if (objectIds.length === 0) return null;
      filter._id = { $in: objectIds };
    }
    return this.rolesModel.findOne(filter).exec();
  }

  async findActiveRoleById(roleId: string) {
    if (!Types.ObjectId.isValid(roleId)) return null;
    return this.rolesModel
      .findOne({
        _id: new Types.ObjectId(roleId),
        status: StatusEnum.ACTIVE,
      })
      .exec();
  }

  async findActiveRolesByIds(roleIds: Array<Types.ObjectId | string> = []) {
    const objectIds = roleIds
      .map((roleId) => roleId?.toString())
      .filter((id): id is string => Boolean(id) && Types.ObjectId.isValid(id))
      .map((id) => new Types.ObjectId(id));
    if (objectIds.length === 0) return [];
    const roles = await this.rolesModel
      .find({
        _id: { $in: objectIds },
        status: StatusEnum.ACTIVE,
      })
      .lean()
      .exec();

    const policyIds = roles.flatMap((role) => role.policyIds ?? []);
    if (policyIds.length === 0) {
      return roles;
    }

    const activePolicies = await this.policyModel
      .find(
        { _id: { $in: policyIds }, status: StatusEnum.ACTIVE },
        { permissions: 1 },
      )
      .lean()
      .exec();
    const policyMap = new Map(
      activePolicies.map((policy) => [
        policy._id.toString(),
        policy.permissions ?? [],
      ]),
    );

    return roles.map((role) => ({
      ...role,
      permissionMatrix: [
        ...(role.policyIds ?? []).flatMap(
          (id) => policyMap.get(id.toString()) ?? [],
        ),
        ...(role.permissionMatrix ?? []),
      ],
    }));
  }

  async findOrganizationIdByPartyId(
    partyId?: Types.ObjectId | string,
    session?: ClientSession,
  ): Promise<Types.ObjectId | undefined> {
    if (!partyId) return undefined;
    const party = await this.partiesModel
      .findById(
        partyId,
        { organizationId: 1 },
        session ? { session } : undefined,
      )
      .lean()
      .exec();
    return party?.organizationId;
  }

  async create(
    dto: CreateUserDto,
    options?: CreateUserOptions,
    accessContext?: AccessContext,
  ) {
    const email = dto.email.trim().toLowerCase();

    if (
      (options?.disallowSuperAdmin ||
        (accessContext &&
          accessContext.role?.code !== RoleCodeEnum.SUPER_ADMIN)) &&
      dto.role?.roleCode === RoleCodeEnum.SUPER_ADMIN
    ) {
      throw new ForbiddenException(
        options?.disallowSuperAdmin
          ? 'Cannot self-register with the super-admin role.'
          : 'Only a super-admin can create a user with the super-admin role.',
      );
    }

    let forcedOrganizationId: Types.ObjectId | undefined;
    const createScope = getRestrictedScope(accessContext);
    if (accessContext && createScope === PermissionScopeEnum.OWN) {
      throw new ForbiddenException(
        'You do not have permission to create another user.',
      );
    }
    if (accessContext && createScope === PermissionScopeEnum.ORG) {
      forcedOrganizationId = getRequiredOrganizationScopeId(accessContext);
      if (dto.organization) {
        throw new ForbiddenException(
          'You cannot create a new organization while creating a user with organization scope.',
        );
      }
      if (!dto.party?.displayName && !dto.name) {
        throw new BadRequestException(
          'Provide name or party.displayName when creating a user within your organization.',
        );
      }
    }

    const hasPartyChildren = Boolean(
      dto.addresses?.length ||
      dto.contacts?.length ||
      dto.bankAccounts?.length ||
      dto.documents?.length,
    );
    const derivedDisplayName =
      dto.party?.displayName ?? dto.name ?? dto.organization?.name;

    if (hasPartyChildren && !derivedDisplayName) {
      throw new BadRequestException(
        'Provide name, party.displayName, or organization.name when supplying addresses, contacts, bankAccounts, or documents.',
      );
    }

    const organizationCode = dto.organization
      ? (dto.organization.code ?? slugifyCode(dto.organization.name))
      : undefined;
    const organizationSlug = dto.organization
      ? slugify(dto.organization.name)
      : undefined;

    const hashedPassword = await bcrypt.hash(dto.password, this.bcryptSaltRounds);

    try {
      return await runWithOptionalSession(this.usersModel, async (session) => {
        const sessionOptions = session ? { session } : undefined;

        const existingUser = await this.usersModel
          .findOne({ email }, null, sessionOptions)
          .exec();
        if (existingUser) {
          throw new ConflictException(
            'An account with this email already exists.',
          );
        }

        if (organizationCode && organizationSlug) {
          const existingOrg = await this.organizationsModel
            .findOne(
              { $or: [{ code: organizationCode }, { slug: organizationSlug }] },
              null,
              sessionOptions,
            )
            .exec();
          if (existingOrg) {
            if (existingOrg.slug === organizationSlug) {
              throw new ConflictException(
                `An organization with slug ${organizationSlug} already exists.`,
              );
            }
            throw new ConflictException(
              `An organization with code ${organizationCode} already exists.`,
            );
          }
        }

        if (dto.addresses?.length) {
          await assertUniqueAddresses(
            this.addressesModel,
            dto.addresses,
            undefined,
            session,
          );
        }
        if (dto.contacts?.length) {
          await assertUniqueContacts(this.contactsModel, dto.contacts, session);
        }
        if (dto.bankAccounts?.length) {
          await assertUniqueBankAccounts(
            this.bankAccountsModel,
            dto.bankAccounts,
            session,
          );
        }
        if (dto.documents?.length) {
          await assertUniqueDocuments(this.docsModel, dto.documents, session);
        }

        const [user] = await this.usersModel.create(
          [
            {
              id: generatePublicId('USR'),
              email,
              password: hashedPassword,
              status: StatusEnum.INACTIVE,
            },
          ],
          sessionOptions,
        );

        let roleDoc = null;
        if (dto.role) {
          roleDoc = await this.resolveOrCreateRole(
            dto.role,
            user._id,
            session,
          );
          user.roleId = [roleDoc._id];
        }

        let partyDoc = null;
        if (derivedDisplayName) {
          const legalName = dto.party?.legalName ?? derivedDisplayName;
          const partySlug = slugify(legalName);
          const existingParty = await this.partiesModel
            .findOne({ slug: partySlug, userId: user._id }, null, sessionOptions)
            .exec();
          if (existingParty) {
            throw new ConflictException(
              `A party with slug ${partySlug} already exists for this user.`,
            );
          }

          const [createdParty] = await this.partiesModel.create(
            [
              {
                id: generatePublicId('PTY'),
                partyType:
                  dto.party?.partyType ??
                  (dto.organization
                    ? PartyTypeEnum.BUSINESS
                    : PartyTypeEnum.INDIVIDUAL),
                displayName: derivedDisplayName,
                legalName,
                slug: partySlug,
                ...(dto.party?.imageUrl ? { imageUrl: dto.party.imageUrl } : {}),
                userId: user._id,
                ...(forcedOrganizationId
                  ? { organizationId: forcedOrganizationId }
                  : {}),
              },
            ],
            sessionOptions,
          );
          partyDoc = createdParty;
          user.partyId = partyDoc._id;
        }

        let organizationDoc = null;
        if (dto.organization && organizationCode && organizationSlug) {
          const [createdOrg] = await this.organizationsModel.create(
            [
              {
                id: generatePublicId('ORG'),
                name: dto.organization.name,
                slug: organizationSlug,
                code: organizationCode,
                type: dto.organization.type,
                userId: user._id,
                status: StatusEnum.INACTIVE,
              },
            ],
            sessionOptions,
          );
          organizationDoc = createdOrg;

          if (partyDoc) {
            partyDoc.organizationId = organizationDoc._id;
            await partyDoc.save(sessionOptions);
          }
        }

        if (user.roleId?.length || user.partyId) {
          await user.save(sessionOptions);
        }

        const insertOptions = session ? { session } : {};

        const addresses =
          partyDoc && dto.addresses?.length
            ? await this.addressesModel.insertMany(
              dto.addresses.map((address) => ({
                id: generatePublicId('ADR'),
                partyId: partyDoc._id,
                addressType: address.addressType,
                addressLine1: address.addressLine1,
                ...(address.addressLine2
                  ? { addressLine2: address.addressLine2 }
                  : {}),
                ...(address.landmark ? { landmark: address.landmark } : {}),
                city: address.city,
                state: address.state,
                country: address.country,
                postalCode: address.postalCode,
                ...(address.latitude !== undefined
                  ? { latitude: address.latitude }
                  : {}),
                ...(address.longitude !== undefined
                  ? { longitude: address.longitude }
                  : {}),
                isPrimary: address.isPrimary ?? false,
              })),
              insertOptions,
            )
            : [];

        const contacts =
          partyDoc && dto.contacts?.length
            ? await this.contactsModel.insertMany(
              dto.contacts.map((contact) => ({
                id: generatePublicId('CNT'),
                partyId: partyDoc._id,
                contactType: contact.contactType,
                value: contact.value,
                isPrimary: contact.isPrimary ?? false,
              })),
              insertOptions,
            )
            : [];

        const bankAccounts =
          partyDoc && dto.bankAccounts?.length
            ? await this.bankAccountsModel.insertMany(
              dto.bankAccounts.map((bank) => ({
                id: generatePublicId('BNK'),
                partyId: partyDoc._id,
                accountHolderName: bank.accountHolderName,
                bankName: bank.bankName,
                accountNumberEncrypted: encryptSensitiveValue(
                  bank.accountNumber,
                ),
                accountNumberLast4: extractLast4(bank.accountNumber),
                ifscCode: bank.ifscCode,
                branchName: bank.branchName,
                accountType: bank.accountType ?? BankAccountTypeEnum.CURRENT,
                verificationStatus: BankVerificationStatusEnum.PENDING,
                isPrimary: bank.isPrimary ?? false,
              })),
              insertOptions,
            )
            : [];

        const documents =
          partyDoc && dto.documents?.length
            ? await this.docsModel.insertMany(
              dto.documents.map((doc) => ({
                id: generatePublicId('DOC'),
                partyId: partyDoc._id,
                documentType: doc.documentType,
                documentNumber: doc.documentNumber,
                documentUrl: doc.documentUrl,
                ...(doc.expiryDate
                  ? { expiryDate: new Date(doc.expiryDate) }
                  : {}),
                verificationStatus: DocumentVerificationStatusEnum.PENDING,
              })),
              insertOptions,
            )
            : [];

        return {
          id: user.id,
          email: user.email,
          status: user.status,
          ...(roleDoc
            ? {
              role: {
                id: roleDoc.id,
                roleCode: roleDoc.rolecode,
                name: roleDoc.name,
                slug: roleDoc.slug,
                status: roleDoc.status,
              },
            }
            : {}),
          ...(partyDoc
            ? {
              party: {
                id: partyDoc.id,
                partyType: partyDoc.partyType,
                displayName: partyDoc.displayName,
                legalName: partyDoc.legalName,
                slug: partyDoc.slug,
                ...(partyDoc.imageUrl ? { imageUrl: partyDoc.imageUrl } : {}),
              },
            }
            : {}),
          ...(organizationDoc
            ? {
              organization: {
                id: organizationDoc.id,
                name: organizationDoc.name,
                slug: organizationDoc.slug,
                code: organizationDoc.code,
                type: organizationDoc.type,
                status: organizationDoc.status,
              },
            }
            : {}),
          addresses: addresses.map((item) => this.toSafeObject(item)),
          contacts: contacts.map((item) => this.toSafeObject(item)),
          bankAccounts: bankAccounts.map((item) =>
            this.sanitizeBankAccount(item),
          ),
          documents: documents.map((item) => this.toSafeObject(item)),
        };
      });
    } catch (error) {
      if (isDuplicateKeyError(error)) {
        throw new ConflictException(formatDuplicateKeyMessage(error));
      }
      throw error;
    }
  }

  async findAll(
    query: QueryUserDto = {},
    accessContext?: AccessContext,
  ): Promise<{ data: any[]; meta: MetaResponse }> {
    const {
      page = 1,
      limit = 10,
      search,
      sortBy = UserSortByEnum.CREATED_AT,
      orderBy = ORDER.DESC,
      status,
    } = query;

    const currentPage = Math.max(1, Number(page) || 1);
    const pageSize = Math.min(100, Math.max(1, Number(limit) || 10));
    const skip = (currentPage - 1) * pageSize;

    const allowedSortFields: Record<string, string> = {
      [UserSortByEnum.CREATED_AT]: 'createdAt',
      [UserSortByEnum.UPDATED_AT]: 'updatedAt',
      [UserSortByEnum.EMAIL]: 'email',
      [UserSortByEnum.STATUS]: 'status',
      [UserSortByEnum.NAME]: 'party.displayName',
    };

    const safeSortBy = allowedSortFields[sortBy] ?? 'createdAt';
    const sortOrder = orderBy === ORDER.ASC ? 1 : -1;

    const searchRegex = search?.trim()
      ? new RegExp(escapeRegex(search.trim()), 'i')
      : null;

    const pipeline: any[] = [];

    const initialMatch: Record<string, any> = {};
    if (status) {
      initialMatch.status = status;
    }

    let orgScopeId: Types.ObjectId | undefined;
    const listScope = getRestrictedScope(accessContext);
    if (accessContext && listScope === PermissionScopeEnum.ORG) {
      orgScopeId = getRequiredOrganizationScopeId(accessContext);
    } else if (accessContext && listScope === PermissionScopeEnum.OWN) {
      initialMatch.$or = Types.ObjectId.isValid(accessContext.userId)
        ? [{ _id: new Types.ObjectId(accessContext.userId) }]
        : [{ id: accessContext.userId }];
    }

    pipeline.push({ $match: initialMatch });

    pipeline.push({
      $lookup: {
        from: 'parties',
        localField: 'partyId',
        foreignField: '_id',
        as: 'party',
      },
    });

    if (orgScopeId) {
      pipeline.push({
        $match: {
          'party.organizationId': orgScopeId,
        },
      });
    }

    pipeline.push({
      $lookup: {
        from: 'organizations',
        localField: 'party.organizationId',
        foreignField: '_id',
        as: 'organization',
      },
    });

    pipeline.push({
      $lookup: {
        from: 'roles',
        localField: 'roleId',
        foreignField: '_id',
        as: 'roles',
      },
    });

    pipeline.push({
      $lookup: {
        from: 'addresses',
        localField: 'party._id',
        foreignField: 'partyId',
        as: 'addresses',
      },
    });

    pipeline.push({
      $lookup: {
        from: 'contacts',
        localField: 'party._id',
        foreignField: 'partyId',
        as: 'contacts',
      },
    });

    pipeline.push({
      $lookup: {
        from: 'bankaccounts',
        localField: 'party._id',
        foreignField: 'partyId',
        as: 'bankAccounts',
      },
    });

    pipeline.push({
      $lookup: {
        from: 'docs',
        localField: 'party._id',
        foreignField: 'partyId',
        as: 'documents',
      },
    });

    if (searchRegex) {
      pipeline.push({
        $match: {
          $or: [
            { email: searchRegex },
            { 'party.displayName': searchRegex },
            { 'party.legalName': searchRegex },
            { 'party.slug': searchRegex },
            { 'organization.name': searchRegex },
            { 'organization.slug': searchRegex },
            { 'organization.code': searchRegex },
            { 'roles.rolecode': searchRegex },
            { 'roles.slug': searchRegex },
            { 'roles.name': searchRegex },
            { 'addresses.addressLine1': searchRegex },
            { 'addresses.addressLine2': searchRegex },
            { 'addresses.city': searchRegex },
            { 'addresses.state': searchRegex },
            { 'addresses.country': searchRegex },
            { 'addresses.postalCode': searchRegex },
            { 'contacts.value': searchRegex },
          ],
        },
      });
    }

    pipeline.push({
      $facet: {
        data: [
          { $sort: { [safeSortBy]: sortOrder } },
          { $skip: skip },
          { $limit: pageSize },
          {
            $project: {
              password: 0,
              'bankAccounts.accountNumberEncrypted': 0,
              'documents.documentNumber': 0,
              'documents.documentUrl': 0,
              'documents.rejectionReason': 0,
            },
          },
        ],
        totalCount: [{ $count: 'total' }],
      },
    });

    const [result] = await this.usersModel.aggregate(pipeline);
    const total = result?.totalCount?.[0]?.total ?? 0;
    const totalPages = Math.ceil(total / pageSize);

    return {
      data: result?.data ?? [],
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

  async findById(id: string, session?: ClientSession): Promise<UserDocument> {
    return findByIdOrPublicId(this.usersModel, id, 'User', session);
  }

  async findPasswordCredentialsById(
    id: string,
    session?: ClientSession,
  ): Promise<Pick<User, 'id' | 'status' | 'password'> & { _id: Types.ObjectId }> {
    const sessionOptions = session ? { session } : undefined;
    const filter = Types.ObjectId.isValid(id) ? { _id: id } : { id };
    const user = await this.usersModel
      .findOne(filter, { _id: 1, id: 1, status: 1, password: 1 }, sessionOptions)
      .lean()
      .exec();
    if (!user) {
      throw new NotFoundException(`User with ID ${id} not found`);
    }
    return user as Pick<User, 'id' | 'status' | 'password'> & {
      _id: Types.ObjectId;
    };
  }

  async hashPassword(password: string): Promise<string> {
    return bcrypt.hash(password, this.bcryptSaltRounds);
  }

  async updatePasswordHash(
    id: string,
    hashedPassword: string,
    session?: ClientSession,
  ): Promise<void> {
    const filter = Types.ObjectId.isValid(id) ? { _id: id } : { id };
    const result = await this.usersModel
      .updateOne(
        filter,
        { $set: { password: hashedPassword } },
        {
          runValidators: true,
          ...(session ? { session } : {}),
        },
      )
      .exec();
    if (result.matchedCount === 0) {
      throw new NotFoundException(`User with ID ${id} not found`);
    }
  }

  async updatePassword(
    id: string,
    password: string,
    session?: ClientSession,
  ): Promise<void> {
    const hashedPassword = await this.hashPassword(password);
    await this.updatePasswordHash(id, hashedPassword, session);
  }

  async findByIdSanitized(
    id: string,
    session?: ClientSession,
    accessContext?: AccessContext,
  ): Promise<Record<string, unknown>> {
    const sessionOptions = session ? { session } : undefined;
    const user = Types.ObjectId.isValid(id)
      ? await this.usersModel
        .findById(id, null, sessionOptions)
        .select('-password')
        .lean()
        .exec()
      : await this.usersModel
        .findOne({ id }, null, sessionOptions)
        .select('-password')
        .lean()
        .exec();
    if (!user) {
      throw new NotFoundException(`User with ID ${id} not found`);
    }
    if (accessContext) {
      await this.assertCanAccessUser(
        user as Pick<User, 'id' | 'partyId'> & { _id: Types.ObjectId },
        accessContext,
        session,
      );
    }
    return user as unknown as Record<string, unknown>;
  }

  async findByEmail(email: string): Promise<UserWithParty> {
    const normalizedEmail = email.trim().toLowerCase();
    const user = await this.usersModel
      .findOne({ email: normalizedEmail })
      .populate('partyId', 'displayName legalName imageUrl')
      .exec();

    if (!user) {
      throw new NotFoundException(`User with email ${normalizedEmail} not found`);
    }

    return user as unknown as UserWithParty;
  }

  async findByContact(
    contactType: ContactTypeEnum,
    value: string,
  ): Promise<UserWithParty> {
    const normalizedValue =
      contactType === ContactTypeEnum.EMAIL
        ? value.trim().toLowerCase()
        : value.trim();

    if (contactType === ContactTypeEnum.EMAIL) {
      const userByEmail = await this.usersModel
        .findOne({ email: normalizedValue })
        .populate('partyId', 'displayName legalName imageUrl')
        .exec();
      if (userByEmail) {
        return userByEmail as unknown as UserWithParty;
      }
    }

    const contact = await this.contactsModel
      .findOne({ contactType, value: normalizedValue })
      .exec();

    if (!contact) {
      throw new NotFoundException(
        `User with ${contactType} ${normalizedValue} not found`,
      );
    }

    const user = await this.usersModel
      .findOne({ partyId: contact.partyId })
      .populate('partyId', 'displayName legalName imageUrl')
      .exec();

    if (!user) {
      throw new NotFoundException(
        `User with ${contactType} ${normalizedValue} not found`,
      );
    }

    return user as unknown as UserWithParty;
  }

  async getProfile(authUser: {
    _id?: Types.ObjectId;
    id?: string;
    roleId?: Types.ObjectId;
  }): Promise<User> {
    const matchQuery: Record<string, unknown> = authUser._id
      ? { _id: authUser._id }
      : { id: authUser.id };
    if (authUser.roleId) {
      matchQuery.roleId = authUser.roleId;
    }

    const [user] = await this.usersModel.aggregate([
      { $match: matchQuery },
      {
        $lookup: {
          from: 'parties',
          localField: 'partyId',
          foreignField: '_id',
          as: 'party',
        },
      },
      {
        $unwind: {
          path: '$party',
          preserveNullAndEmptyArrays: true,
        },
      },
      {
        $lookup: {
          from: 'organizations',
          localField: 'party.organizationId',
          foreignField: '_id',
          as: 'organization',
        },
      },
      {
        $unwind: {
          path: '$organization',
          preserveNullAndEmptyArrays: true,
        },
      },
      {
        $lookup: {
          from: 'roles',
          localField: 'roleId',
          foreignField: '_id',
          as: 'roles',
        },
      },
      ...(authUser.roleId
        ? [
          {
            $set: {
              role: {
                $arrayElemAt: [
                  {
                    $filter: {
                      input: '$roles',
                      as: 'role',
                      cond: { $eq: ['$$role._id', authUser.roleId] },
                    },
                  },
                  0,
                ],
              },
            },
          },
          { $unset: 'roles' },
        ]
        : []),
      {
        $lookup: {
          from: 'addresses',
          localField: 'party._id',
          foreignField: 'partyId',
          as: 'addresses',
        },
      },
      {
        $lookup: {
          from: 'contacts',
          localField: 'party._id',
          foreignField: 'partyId',
          as: 'contacts',
        },
      },
      {
        $lookup: {
          from: 'bankaccounts',
          localField: 'party._id',
          foreignField: 'partyId',
          as: 'bankAccounts',
        },
      },
      {
        $lookup: {
          from: 'docs',
          localField: 'party._id',
          foreignField: 'partyId',
          as: 'documents',
        },
      },
      {
        $project: {
          password: 0,
          partyId: 0,
          roleId: 0,
          'bankAccounts.accountNumberEncrypted': 0,
          'documents.documentNumber': 0,
          'documents.documentUrl': 0,
          'documents.rejectionReason': 0,
        },
      },
    ]);

    if (!user) {
      throw new NotFoundException(
        `User with ID ${authUser._id ?? authUser.id} not found`,
      );
    }

    return user;
  }

  async update(
    id: string,
    dto: UpdateUserDto,
    accessContext?: AccessContext,
  ) {
    const hashedPassword =
      dto.password !== undefined
        ? await bcrypt.hash(dto.password, this.bcryptSaltRounds)
        : undefined;

    try {
      return await runWithOptionalSession(this.usersModel, async (session) => {
        const sessionOptions = session ? { session } : undefined;
        const user = await this.findById(id, session);
        const targetOrgId = await this.assertCanAccessUser(
          user,
          accessContext,
          session,
        );
        await this.assertTargetNotSuperAdmin(user, accessContext, session);
        await this.assertTargetNotOrgOwner(
          user,
          accessContext,
          session,
          targetOrgId,
        );
        if (dto.role) {
          this.assertCanManageRole(dto.role.roleCode, accessContext);
        }
        if (
          !hasAllAccess(accessContext) &&
          (dto.organization?.status !== undefined ||
            dto.organization?.policyIds !== undefined)
        ) {
          throw new ForbiddenException(
            'Only a super-admin, sub-admin, or user with all scope can update organization status or policies.',
          );
        }
        const roleDoc = dto.role
          ? await this.resolveOrCreateRole(dto.role, user._id, session)
          : undefined;
        if (roleDoc) {
          await this.assertCanAssignRole(roleDoc, accessContext, session);
        }
        const directUpdates: Partial<User> = {
          email:
            dto.email !== undefined ? dto.email.trim().toLowerCase() : undefined,
          password: hashedPassword,
          status: dto.status,
          roleId: roleDoc ? [roleDoc._id] : undefined,
        };

        const hasPartyChildren = Boolean(
          dto.addresses?.length ||
          dto.contacts?.length ||
          dto.bankAccounts?.length ||
          dto.documents?.length,
        );

        let effectivePartyId = user.partyId;
        let existingPartyOrgId: Types.ObjectId | undefined;
        let loadedExistingParty = false;

        if (dto.party || dto.name) {
          const displayName = dto.party?.displayName ?? dto.name;
          if (user.partyId) {
            const existingParty = await this.partiesModel
              .findById(user.partyId, null, sessionOptions)
              .exec();
            if (!existingParty) {
              throw new NotFoundException(
                `Party with ID ${user.partyId} not found`,
              );
            }
            loadedExistingParty = true;
            existingPartyOrgId = existingParty.organizationId;

            const partyUpdates = getChangedFields<Party, Party>(
              existingParty.toObject(),
              {
                ...dto.party,
                displayName,
                slug: dto.party?.legalName
                  ? slugify(dto.party.legalName)
                  : undefined,
              },
            );
            if (partyUpdates.slug) {
              const duplicateParty = await this.partiesModel
                .findOne(
                  {
                    slug: partyUpdates.slug,
                    userId: user._id,
                    _id: { $ne: user.partyId },
                  },
                  null,
                  sessionOptions,
                )
                .exec();
              if (duplicateParty) {
                throw new ConflictException(
                  `A party with slug ${partyUpdates.slug} already exists for this user.`,
                );
              }
            }
            if (Object.keys(partyUpdates).length > 0) {
              await this.partiesModel
                .findByIdAndUpdate(
                  user.partyId,
                  { $set: partyUpdates },
                  {
                    runValidators: true,
                    ...(session ? { session } : {}),
                  },
                )
                .exec();
            }
          } else {
            if (!displayName) {
              throw new BadRequestException(
                'Provide name or party.displayName when creating a party.',
              );
            }
            const legalName = dto.party?.legalName ?? displayName;
            const partySlug = slugify(legalName);
            const duplicateParty = await this.partiesModel
              .findOne({ slug: partySlug, userId: user._id }, null, sessionOptions)
              .exec();
            if (duplicateParty) {
              throw new ConflictException(
                `A party with slug ${partySlug} already exists for this user.`,
              );
            }
            const [createdParty] = await this.partiesModel.create(
              [
                {
                  id: generatePublicId('PTY'),
                  partyType:
                    dto.party?.partyType ??
                    (dto.organization
                      ? PartyTypeEnum.BUSINESS
                      : PartyTypeEnum.INDIVIDUAL),
                  displayName,
                  legalName,
                  slug: partySlug,
                  ...(dto.party?.imageUrl
                    ? { imageUrl: dto.party.imageUrl }
                    : {}),
                  userId: user._id,
                },
              ],
              sessionOptions,
            );
            effectivePartyId = createdParty._id;
            directUpdates.partyId = createdParty._id;
          }
        }

        if (dto.organization) {
          const slug =
            dto.organization.name !== undefined
              ? slugify(dto.organization.name)
              : undefined;
          const existingOrgId = loadedExistingParty
            ? existingPartyOrgId
            : user.partyId && effectivePartyId === user.partyId
              ? await this.findOrganizationIdByPartyId(user.partyId, session)
              : undefined;
          if (existingOrgId) {
            const existingOrganization = await this.organizationsModel
              .findById(existingOrgId, null, sessionOptions)
              .exec();
            if (!existingOrganization) {
              throw new NotFoundException(
                `Organization with ID ${existingOrgId} not found`,
              );
            }
            const { policyIds: rawOrgPolicyIds, ...orgDtoRest } =
              dto.organization;
            const resolvedOrgPolicies =
              rawOrgPolicyIds !== undefined
                ? await resolvePoliciesByIdsOrPublicIds(
                    this.policyModel,
                    rawOrgPolicyIds,
                    session,
                  )
                : undefined;
            const orgUpdates = getChangedFields<Organization, Organization>(
              existingOrganization.toObject(),
              {
                ...orgDtoRest,
                ...(resolvedOrgPolicies
                  ? { policyIds: resolvedOrgPolicies.objectIds }
                  : {}),
                slug,
              },
            );
            if (orgUpdates.code || orgUpdates.slug) {
              const conflictConditions: Record<string, unknown>[] = [];
              if (orgUpdates.code) {
                conflictConditions.push({ code: orgUpdates.code });
              }
              if (orgUpdates.slug) {
                conflictConditions.push({ slug: orgUpdates.slug });
              }
              const duplicateOrg = await this.organizationsModel
                .findOne(
                  {
                    $or: conflictConditions,
                    _id: { $ne: existingOrgId },
                  },
                  null,
                  sessionOptions,
                )
                .exec();
              if (duplicateOrg) {
                throw new ConflictException(
                  duplicateOrg.slug === orgUpdates.slug
                    ? `An organization with slug ${orgUpdates.slug} already exists.`
                    : `An organization with code ${orgUpdates.code} already exists.`,
                );
              }
            }
            if (Object.keys(orgUpdates).length > 0) {
              await this.organizationsModel
                .findByIdAndUpdate(
                  existingOrgId,
                  { $set: orgUpdates },
                  {
                    runValidators: true,
                    ...(session ? { session } : {}),
                  },
                )
                .exec();
            }
          } else {
            if (!dto.organization.name || !dto.organization.type || !slug) {
              throw new BadRequestException(
                'organization.name and organization.type are required when creating an organization.',
              );
            }
            const code =
              dto.organization.code ?? slugifyCode(dto.organization.name);
            const existingOrg = await this.organizationsModel
              .findOne({ $or: [{ code }, { slug }] }, null, sessionOptions)
              .exec();
            if (existingOrg) {
              throw new ConflictException(
                existingOrg.slug === slug
                  ? `An organization with slug ${slug} already exists.`
                  : `An organization with code ${code} already exists.`,
              );
            }
            if (!effectivePartyId) {
              const partySlug = slugify(dto.organization.name);
              const duplicateParty = await this.partiesModel
                .findOne(
                  { slug: partySlug, userId: user._id },
                  null,
                  sessionOptions,
                )
                .exec();
              if (duplicateParty) {
                throw new ConflictException(
                  `A party with slug ${partySlug} already exists for this user.`,
                );
              }
              const [createdParty] = await this.partiesModel.create(
                [
                  {
                    id: generatePublicId('PTY'),
                    partyType: PartyTypeEnum.BUSINESS,
                    displayName: dto.organization.name,
                    legalName: dto.organization.name,
                    slug: partySlug,
                    userId: user._id,
                  },
                ],
                sessionOptions,
              );
              effectivePartyId = createdParty._id;
              directUpdates.partyId = createdParty._id;
            }
            const resolvedNewOrgPolicies = dto.organization.policyIds?.length
              ? await resolvePoliciesByIdsOrPublicIds(
                  this.policyModel,
                  dto.organization.policyIds,
                  session,
                )
              : undefined;
            const [createdOrg] = await this.organizationsModel.create(
              [
                {
                  id: generatePublicId('ORG'),
                  name: dto.organization.name,
                  slug,
                  code,
                  type: dto.organization.type,
                  userId: user._id,
                  ...(resolvedNewOrgPolicies?.objectIds.length
                    ? { policyIds: resolvedNewOrgPolicies.objectIds }
                    : {}),
                  status: dto.organization.status ?? StatusEnum.INACTIVE,
                },
              ],
              sessionOptions,
            );
            await this.partiesModel
              .findByIdAndUpdate(
                effectivePartyId,
                { $set: { organizationId: createdOrg._id } },
                {
                  runValidators: true,
                  ...(session ? { session } : {}),
                },
              )
              .exec();
          }
        }

        if (hasPartyChildren) {
          if (!effectivePartyId) {
            throw new BadRequestException(
              'Provide name, party.displayName, or organization.name when supplying addresses, contacts, bankAccounts, or documents.',
            );
          }

          if (dto.addresses?.length) {
            await this.syncAddresses(effectivePartyId, dto.addresses, session);
          }
          if (dto.contacts?.length) {
            await this.syncContacts(effectivePartyId, dto.contacts, session);
          }
          if (dto.bankAccounts?.length) {
            await this.syncBankAccounts(
              effectivePartyId,
              dto.bankAccounts,
              session,
            );
          }
          if (dto.documents?.length) {
            await this.syncDocuments(effectivePartyId, dto.documents, session);
          }
        }

        const updateData = getChangedFields<User, User>(
          user.toObject(),
          directUpdates,
        );
        if (Object.keys(updateData).length === 0) {
          return this.findByIdSanitized(id, session);
        }

        if (updateData.email) {
          const duplicate = await this.usersModel
            .findOne(
              { email: updateData.email, _id: { $ne: user._id } },
              null,
              sessionOptions,
            )
            .exec();
          if (duplicate) {
            throw new ConflictException(
              'An account with this email already exists.',
            );
          }
        }

        const updatedUser = await this.usersModel
          .findByIdAndUpdate(
            user._id,
            { $set: updateData },
            {
              returnDocument: 'after',
              runValidators: true,
              ...(session ? { session } : {}),
            },
          )
          .select('-password')
          .exec();

        if (!updatedUser) {
          throw new NotFoundException(`User with ID ${id} not found`);
        }

        return updatedUser;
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
    const user = await this.findById(id);
    const targetOrgId = await this.assertCanAccessUser(user, accessContext);
    await this.assertTargetNotSuperAdmin(user, accessContext);
    await this.assertTargetNotOrgOwner(
      user,
      accessContext,
      undefined,
      targetOrgId,
    );
    await this.usersModel.findByIdAndDelete(user._id).exec();
    return { deleted: true, id: user.id };
  }

  async updatePartyChild(
    userId: string,
    resource: ProfileResourceEnum,
    itemId: string,
    payload:
      | UpdateAddressDto
      | UpdateContactDto
      | UpdateBankAccountDto
      | UpdateDocDto,
    accessContext?: AccessContext,
  ): Promise<void> {
    try {
      await runWithOptionalSession(this.usersModel, async (session) => {
        const user = await this.findById(userId, session);
        const targetOrgId = await this.assertCanAccessUser(
          user,
          accessContext,
          session,
        );
        await this.assertTargetNotSuperAdmin(user, accessContext, session);
        await this.assertTargetNotOrgOwner(
          user,
          accessContext,
          session,
          targetOrgId,
        );
        if (!user.partyId) {
          throw new NotFoundException(
            'User does not have a linked party profile.',
          );
        }

        switch (resource) {
          case ProfileResourceEnum.ADDRESSES:
            await this.syncAddresses(
              user.partyId,
              [{ ...(payload as UpdateAddressDto), id: itemId }],
              session,
            );
            break;
          case ProfileResourceEnum.CONTACTS:
            await this.syncContacts(
              user.partyId,
              [{ ...(payload as UpdateContactDto), id: itemId }],
              session,
            );
            break;
          case ProfileResourceEnum.BANK_ACCOUNTS:
            await this.syncBankAccounts(
              user.partyId,
              [{ ...(payload as UpdateBankAccountDto), id: itemId }],
              session,
            );
            break;
          case ProfileResourceEnum.DOCUMENTS:
            await this.syncDocuments(
              user.partyId,
              [{ ...(payload as UpdateDocDto), id: itemId }],
              session,
            );
            break;
        }
      });
    } catch (error) {
      if (isDuplicateKeyError(error)) {
        throw new ConflictException(formatDuplicateKeyMessage(error));
      }
      throw error;
    }
  }

  async removePartyChild(
    userId: string,
    resource: ProfileResourceEnum,
    itemId: string,
    accessContext?: AccessContext,
  ): Promise<{ deleted: true; resource: ProfileResourceEnum; id: string }> {
    return runWithOptionalSession(this.usersModel, async (session) => {
      const user = await this.findById(userId, session);
      const targetOrgId = await this.assertCanAccessUser(
        user,
        accessContext,
        session,
      );
      await this.assertTargetNotSuperAdmin(user, accessContext, session);
      await this.assertTargetNotOrgOwner(
        user,
        accessContext,
        session,
        targetOrgId,
      );
      if (!user.partyId) {
        throw new NotFoundException(
          'User does not have a linked party profile.',
        );
      }

      const sessionOptions = session ? { session } : undefined;
      switch (resource) {
        case ProfileResourceEnum.ADDRESSES: {
          const existing = await this.findPartyChildById(
            this.addressesModel,
            user.partyId,
            itemId,
            'Address',
            session,
          );
          await this.addressesModel
            .findByIdAndDelete(existing._id, sessionOptions)
            .exec();
          return { deleted: true as const, resource, id: existing.id };
        }
        case ProfileResourceEnum.CONTACTS: {
          const existing = await this.findPartyChildById(
            this.contactsModel,
            user.partyId,
            itemId,
            'Contact',
            session,
          );
          await this.contactsModel
            .findByIdAndDelete(existing._id, sessionOptions)
            .exec();
          return { deleted: true as const, resource, id: existing.id };
        }
        case ProfileResourceEnum.BANK_ACCOUNTS: {
          const existing = await this.findPartyChildById(
            this.bankAccountsModel,
            user.partyId,
            itemId,
            'Bank account',
            session,
          );
          await this.bankAccountsModel
            .findByIdAndDelete(existing._id, sessionOptions)
            .exec();
          return { deleted: true as const, resource, id: existing.id };
        }
        case ProfileResourceEnum.DOCUMENTS: {
          const existing = await this.findPartyChildById(
            this.docsModel,
            user.partyId,
            itemId,
            'Document',
            session,
          );
          await this.docsModel
            .findByIdAndDelete(existing._id, sessionOptions)
            .exec();
          return { deleted: true as const, resource, id: existing.id };
        }
      }
    });
  }

  async assignRole(
    userId: string,
    dto: AssignUserRoleDto,
    accessContext?: AccessContext,
  ) {
    return runWithOptionalSession(this.usersModel, async (session) => {
      const user = await this.findById(userId, session);
      const targetOrgId = await this.assertCanAccessUser(
        user,
        accessContext,
        session,
      );
      await this.assertTargetNotSuperAdmin(user, accessContext, session);
      await this.assertTargetNotOrgOwner(
        user,
        accessContext,
        session,
        targetOrgId,
      );
      const role = await this.resolveExistingRole(dto.roleId, session);
      await this.assertCanAssignRole(role, accessContext, session);

      const updated = await this.usersModel
        .findByIdAndUpdate(
          user._id,
          { $addToSet: { roleId: role._id } },
          {
            returnDocument: 'after',
            runValidators: true,
            ...(session ? { session } : {}),
          },
        )
        .select('-password')
        .exec();

      if (!updated) {
        throw new NotFoundException(`User with ID ${userId} not found`);
      }

      await this.rolesModel
        .updateOne(
          { _id: role._id },
          { $set: { userId: user._id } },
          session ? { session } : undefined,
        )
        .exec();

      return {
        id: updated.id,
        email: updated.email,
        roleIds: (updated.roleId ?? []).map((id) => id.toString()),
        assignedRole: {
          id: role.id,
          roleCode: role.rolecode,
          name: role.name,
          status: role.status,
        },
      };
    });
  }

  async reassignRoles(
    userId: string,
    dto: ReassignUserRolesDto,
    accessContext?: AccessContext,
  ) {
    return runWithOptionalSession(this.usersModel, async (session) => {
      const user = await this.findById(userId, session);
      const targetOrgId = await this.assertCanAccessUser(
        user,
        accessContext,
        session,
      );
      await this.assertTargetNotSuperAdmin(user, accessContext, session);
      await this.assertTargetNotOrgOwner(
        user,
        accessContext,
        session,
        targetOrgId,
      );
      const uniqueRoles = new Map<
        string,
        Awaited<ReturnType<UsersService['resolveExistingRole']>>
      >();

      for (const roleIdentifier of dto.roleIds) {
        const role = await this.resolveExistingRole(roleIdentifier, session);
        await this.assertCanAssignRole(role, accessContext, session);
        uniqueRoles.set(role._id.toString(), role);
      }

      const roles = Array.from(uniqueRoles.values());
      const nextRoleIds = roles.map((role) => role._id);
      const nextRoleIdStrings = new Set(nextRoleIds.map((id) => id.toString()));
      const removedRoleIds = (user.roleId ?? []).filter(
        (existingId) => !nextRoleIdStrings.has(existingId.toString()),
      );

      const updated = await this.usersModel
        .findByIdAndUpdate(
          user._id,
          { $set: { roleId: nextRoleIds } },
          {
            returnDocument: 'after',
            runValidators: true,
            ...(session ? { session } : {}),
          },
        )
        .select('-password')
        .exec();

      if (!updated) {
        throw new NotFoundException(`User with ID ${userId} not found`);
      }

      const sessionOptions = session ? { session } : undefined;
      if (removedRoleIds.length > 0) {
        await this.rolesModel
          .updateMany(
            { _id: { $in: removedRoleIds }, userId: user._id },
            { $unset: { userId: '' } },
            sessionOptions,
          )
          .exec();
      }
      await this.rolesModel
        .updateMany(
          { _id: { $in: nextRoleIds } },
          { $set: { userId: user._id } },
          sessionOptions,
        )
        .exec();

      return {
        id: updated.id,
        email: updated.email,
        roles: roles.map((role) => ({
          id: role.id,
          roleCode: role.rolecode,
          name: role.name,
          status: role.status,
        })),
      };
    });
  }

  async removeRole(
    userId: string,
    roleId: string,
    accessContext?: AccessContext,
  ) {
    return runWithOptionalSession(this.usersModel, async (session) => {
      const user = await this.findById(userId, session);
      const targetOrgId = await this.assertCanAccessUser(
        user,
        accessContext,
        session,
      );
      await this.assertTargetNotSuperAdmin(user, accessContext, session);
      await this.assertTargetNotOrgOwner(
        user,
        accessContext,
        session,
        targetOrgId,
      );
      const role = await this.resolveExistingRole(roleId, session);
      await this.assertCanAssignRole(role, accessContext, session);

      const isAssigned = (user.roleId ?? []).some(
        (assignedId) => assignedId.toString() === role._id.toString(),
      );
      if (!isAssigned) {
        throw new NotFoundException(
          `Role ${roleId} is not assigned to user ${userId}`,
        );
      }

      const updated = await this.usersModel
        .findByIdAndUpdate(
          user._id,
          { $pull: { roleId: role._id } },
          {
            returnDocument: 'after',
            runValidators: true,
            ...(session ? { session } : {}),
          },
        )
        .select('-password')
        .exec();

      if (!updated) {
        throw new NotFoundException(`User with ID ${userId} not found`);
      }

      if (role.userId?.toString() === user._id.toString()) {
        await this.rolesModel
          .updateOne(
            { _id: role._id, userId: user._id },
            { $unset: { userId: '' } },
            session ? { session } : undefined,
          )
          .exec();
      }

      return {
        id: updated.id,
        email: updated.email,
        removedRoleId: role.id,
        roleIds: (updated.roleId ?? []).map((id) => id.toString()),
      };
    });
  }

  async attachOrganizationPolicy(
    userId: string,
    policyIdentifier: string,
    accessContext?: AccessContext,
  ) {
    if (!hasAllAccess(accessContext)) {
      throw new ForbiddenException(
        'Only a super-admin, sub-admin, or user with all scope can attach organization policies.',
      );
    }

    return runWithOptionalSession(this.usersModel, async (session) => {
      const options = session ? { session } : undefined;
      const user = await this.findById(userId, session);
      const orgId = await this.findOrganizationIdByPartyId(
        user.partyId,
        session,
      );
      if (!orgId) {
        throw new NotFoundException(
          'User does not have a linked organization.',
        );
      }

      const resolved = await resolvePoliciesByIdsOrPublicIds(
        this.policyModel,
        [policyIdentifier],
        session,
      );
      const [policyObjectId] = resolved.objectIds;
      const updated = await this.organizationsModel
        .findByIdAndUpdate(
          orgId,
          { $addToSet: { policyIds: policyObjectId } },
          {
            returnDocument: 'after',
            runValidators: true,
            ...options,
          },
        )
        .exec();

      if (!updated) {
        throw new NotFoundException(`Organization with ID ${orgId.toString()} not found`);
      }
      return updated;
    });
  }

  async detachOrganizationPolicy(
    userId: string,
    policyIdentifier: string,
    accessContext?: AccessContext,
  ) {
    if (!hasAllAccess(accessContext)) {
      throw new ForbiddenException(
        'Only a super-admin, sub-admin, or user with all scope can detach organization policies.',
      );
    }

    return runWithOptionalSession(this.usersModel, async (session) => {
      const options = session ? { session } : undefined;
      const user = await this.findById(userId, session);
      const orgId = await this.findOrganizationIdByPartyId(
        user.partyId,
        session,
      );
      if (!orgId) {
        throw new NotFoundException(
          'User does not have a linked organization.',
        );
      }

      const organization = await this.organizationsModel
        .findById(orgId, null, options)
        .exec();
      if (!organization) {
        throw new NotFoundException(`Organization with ID ${orgId.toString()} not found`);
      }

      const resolved = await resolvePoliciesByIdsOrPublicIds(
        this.policyModel,
        [policyIdentifier],
        session,
      );
      const [policyObjectId] = resolved.objectIds;
      const isAttached = (organization.policyIds ?? []).some(
        (existingId) => existingId.toString() === policyObjectId.toString(),
      );
      if (!isAttached) {
        throw new NotFoundException(
          `Policy ${policyIdentifier} is not attached to organization ${organization.id}`,
        );
      }

      const updated = await this.organizationsModel
        .findByIdAndUpdate(
          orgId,
          { $pull: { policyIds: policyObjectId } },
          {
            returnDocument: 'after',
            runValidators: true,
            ...options,
          },
        )
        .exec();

      if (!updated) {
        throw new NotFoundException(`Organization with ID ${orgId.toString()} not found`);
      }
      return updated;
    });
  }

  private async resolveExistingRole(
    identifier: string,
    session?: ClientSession,
  ) {
    const trimmed = identifier.trim();
    const options = session ? { session } : undefined;
    const role = Types.ObjectId.isValid(trimmed)
      ? await this.rolesModel.findById(trimmed, null, options).exec()
      : await this.rolesModel
          .findOne(
            {
              $or: [
                { id: trimmed },
                { rolecode: trimmed.toLowerCase() },
                { slug: trimmed.toLowerCase() },
              ],
            },
            null,
            options,
          )
          .exec();

    if (!role) {
      throw new NotFoundException(`Role with ID ${identifier} not found`);
    }

    return role;
  }

  private async assertCanAccessUser(
    targetUser: Pick<User, 'id' | 'partyId'> & { _id: Types.ObjectId },
    accessContext?: AccessContext,
    session?: ClientSession,
  ): Promise<Types.ObjectId | undefined> {
    const scope = getRestrictedScope(accessContext);
    if (!accessContext || !scope) {
      return undefined;
    }

    if (scope === PermissionScopeEnum.OWN) {
      assertOwnScopeMatch(
        targetUser.id === accessContext.userId ||
          targetUser._id.toString() === accessContext.userId,
        'user record',
      );
      return undefined;
    }

    const targetOrgId = await this.findOrganizationIdByPartyId(
      targetUser.partyId,
      session,
    );
    assertOrganizationScopeMatch(accessContext, targetOrgId, 'users');
    return targetOrgId;
  }

  private async assertTargetNotSuperAdmin(
    targetUser: Pick<User, 'roleId'>,
    accessContext?: AccessContext,
    session?: ClientSession,
  ): Promise<void> {
    if (
      !accessContext ||
      accessContext.role?.code === RoleCodeEnum.SUPER_ADMIN ||
      !targetUser.roleId?.length
    ) {
      return;
    }

    const superAdminRole = await this.rolesModel
      .findOne(
        {
          _id: { $in: targetUser.roleId },
          rolecode: RoleCodeEnum.SUPER_ADMIN,
        },
        { _id: 1 },
        session ? { session } : undefined,
      )
      .exec();

    if (superAdminRole) {
      throw new ForbiddenException(
        'Only a super-admin can modify or delete a super-admin account.',
      );
    }
  }

  private async assertTargetNotOrgOwner(
    targetUser: Pick<User, 'id' | 'partyId'> & { _id: Types.ObjectId },
    accessContext?: AccessContext,
    session?: ClientSession,
    resolvedOrgId?: Types.ObjectId,
  ): Promise<void> {
    if (!accessContext || hasAllAccess(accessContext)) {
      return;
    }

    const isSelf =
      targetUser.id === accessContext.userId ||
      targetUser._id.toString() === accessContext.userId;
    if (isSelf) {
      return;
    }

    const targetOrgId =
      resolvedOrgId ??
      (await this.findOrganizationIdByPartyId(targetUser.partyId, session));
    if (!targetOrgId) {
      return;
    }

    const organization = await this.organizationsModel
      .findById(targetOrgId, { userId: 1 }, session ? { session } : undefined)
      .exec();

    if (organization?.userId?.toString() === targetUser._id.toString()) {
      throw new ForbiddenException(
        'Only a super-admin, sub-admin, or the organization owner can modify or delete the organization owner account.',
      );
    }
  }

  private async assertCanAssignRole(
    role: Role,
    accessContext?: AccessContext,
    session?: ClientSession,
  ): Promise<void> {
    this.assertCanManageRole(role.rolecode, accessContext);
    if (
      !accessContext ||
      accessContext.role?.code === RoleCodeEnum.SUPER_ADMIN
    ) {
      return;
    }

    const options = session ? { session } : undefined;
    const scope = getRestrictedScope(accessContext);
    if (scope === PermissionScopeEnum.ORG) {
      const orgId = getRequiredOrganizationScopeId(accessContext);
      const organization = await this.organizationsModel
        .findById(orgId, { userId: 1 }, options)
        .exec();
      if (
        !organization ||
        role.createdBy?.toString() !== organization.userId.toString()
      ) {
        throw new ForbiddenException(
          'You cannot assign or remove a role that belongs to another organization.',
        );
      }
    } else if (scope === PermissionScopeEnum.OWN) {
      const actor = await this.findById(accessContext.userId, session);
      assertOwnScopeMatch(
        role.createdBy?.toString() === actor._id.toString() ||
          role.userId?.toString() === actor._id.toString(),
        'role',
      );
    }

    const effectiveRoleMatrix = await resolveEffectiveRoleMatrix(
      role,
      this.policyModel,
      session,
    );
    if (!effectiveRoleMatrix.length) {
      return;
    }

    const actorRoleIds =
      accessContext.role?.id && Types.ObjectId.isValid(accessContext.role.id)
        ? undefined
        : (await this.findById(accessContext.userId, session)).roleId;
    const actorMatrix = await resolveActorPermissionMatrix(
      this.rolesModel,
      accessContext,
      actorRoleIds,
      session,
      this.policyModel,
    );

    assertMatrixWithinBoundary(effectiveRoleMatrix, actorMatrix);
  }

  private assertCanManageRole(
    roleCode: string,
    accessContext?: AccessContext,
  ) {
    assertCanManageRoleCode(
      roleCode,
      accessContext,
      'assign, reassign, or remove',
      true,
    );
  }

  private async resolveOrCreateRole(
    roleInput: UserRoleInputDto,
    ownerUserId: Types.ObjectId,
    session?: ClientSession,
  ) {
    const options = session ? { session } : undefined;
    const name = roleInput.name ?? formatCodeAsName(roleInput.roleCode);
    const slug = slugify(name);

    const existingRole = await this.rolesModel
      .findOne(
        roleInput.roleCode === RoleCodeEnum.SUPER_ADMIN
          ? { rolecode: RoleCodeEnum.SUPER_ADMIN }
          : { slug, createdBy: ownerUserId },
        null,
        options,
      )
      .exec();
    if (existingRole) {
      return existingRole;
    }

    const [createdRole] = await this.rolesModel.create(
      [
        {
          id: generatePublicId('ROLE'),
          rolecode: roleInput.roleCode,
          name,
          slug,
          createdBy: ownerUserId,
          userId: ownerUserId,
          permissionMatrix: [],
          status: StatusEnum.INACTIVE,
        },
      ],
      options,
    );
    return createdRole;
  }

  private async syncAddresses(
    partyId: Types.ObjectId,
    items: UpdateAddressDto[],
    session?: ClientSession,
  ): Promise<void> {
    const sessionOptions = session ? { session } : undefined;
    const seenCoords = new Set<string>();

    for (const item of items) {
      if (item.id) {
        const existing = await this.findPartyChildById(
          this.addressesModel,
          partyId,
          item.id,
          'Address',
          session,
        );
        const { id: _id, ...payload } = item;
        const updates = getChangedFields<Address, Address>(
          existing.toObject(),
          payload,
        );
        if (Object.keys(updates).length === 0) continue;

        const nextLat = updates.latitude ?? existing.latitude;
        const nextLng = updates.longitude ?? existing.longitude;
        if (typeof nextLat === 'number' && typeof nextLng === 'number') {
          const coordKey = `${nextLat}::${nextLng}`;
          if (seenCoords.has(coordKey)) {
            throw new ConflictException(
              `Duplicate address coordinates in request: (${nextLat}, ${nextLng}).`,
            );
          }
          seenCoords.add(coordKey);
          const duplicate = await this.addressesModel
            .findOne(
              {
                partyId,
                latitude: nextLat,
                longitude: nextLng,
                _id: { $ne: existing._id },
              },
              null,
              sessionOptions,
            )
            .exec();
          if (duplicate) {
            throw new ConflictException(
              `An address with latitude ${nextLat} and longitude ${nextLng} already exists for this party.`,
            );
          }
        }

        await this.addressesModel
          .findByIdAndUpdate(
            existing._id,
            { $set: updates },
            {
              runValidators: true,
              ...(session ? { session } : {}),
            },
          )
          .exec();
      } else {
        if (
          !item.addressType ||
          !item.addressLine1 ||
          !item.city ||
          !item.state ||
          !item.country ||
          !item.postalCode
        ) {
          throw new BadRequestException(
            'addressType, addressLine1, city, state, country, and postalCode are required when adding a new address.',
          );
        }
        if (
          typeof item.latitude === 'number' &&
          typeof item.longitude === 'number'
        ) {
          const coordKey = `${item.latitude}::${item.longitude}`;
          if (seenCoords.has(coordKey)) {
            throw new ConflictException(
              `Duplicate address coordinates in request: (${item.latitude}, ${item.longitude}).`,
            );
          }
          seenCoords.add(coordKey);
          await assertUniqueAddresses(
            this.addressesModel,
            [{ latitude: item.latitude, longitude: item.longitude }],
            partyId,
            session,
          );
        }
        await this.addressesModel.create(
          [
            {
              id: generatePublicId('ADR'),
              partyId,
              addressType: item.addressType,
              addressLine1: item.addressLine1,
              ...(item.addressLine2 ? { addressLine2: item.addressLine2 } : {}),
              ...(item.landmark ? { landmark: item.landmark } : {}),
              city: item.city,
              state: item.state,
              country: item.country,
              postalCode: item.postalCode,
              ...(item.latitude !== undefined
                ? { latitude: item.latitude }
                : {}),
              ...(item.longitude !== undefined
                ? { longitude: item.longitude }
                : {}),
              isPrimary: item.isPrimary ?? false,
            },
          ],
          sessionOptions,
        );
      }
    }
  }

  private async syncContacts(
    partyId: Types.ObjectId,
    items: UpdateContactDto[],
    session?: ClientSession,
  ): Promise<void> {
    const sessionOptions = session ? { session } : undefined;
    const seenPairs = new Set<string>();

    for (const item of items) {
      if (item.id) {
        const existing = await this.findPartyChildById(
          this.contactsModel,
          partyId,
          item.id,
          'Contact',
          session,
        );
        const { id: _id, ...payload } = item;
        const updates = getChangedFields<Contact, Contact>(
          existing.toObject(),
          payload,
        );
        if (Object.keys(updates).length === 0) continue;

        const nextType = (updates.contactType ?? existing.contactType)
          .trim()
          .toLowerCase() as ContactTypeEnum;
        const nextValue = (updates.value ?? existing.value).trim();
        const pairKey = `${nextType}::${nextValue}`;
        if (seenPairs.has(pairKey)) {
          throw new ConflictException(
            `Duplicate contact in request: (${nextType}, ${nextValue}).`,
          );
        }
        seenPairs.add(pairKey);

        if (updates.contactType || updates.value) {
          const duplicate = await this.contactsModel
            .findOne(
              {
                contactType: nextType,
                value: nextValue,
                _id: { $ne: existing._id },
              },
              null,
              sessionOptions,
            )
            .exec();
          if (duplicate) {
            throw new ConflictException(
              `A contact with type ${nextType} and value ${nextValue} already exists.`,
            );
          }
        }

        await this.contactsModel
          .findByIdAndUpdate(
            existing._id,
            { $set: updates },
            {
              runValidators: true,
              ...(session ? { session } : {}),
            },
          )
          .exec();
      } else {
        if (!item.contactType || !item.value) {
          throw new BadRequestException(
            'contactType and value are required when adding a new contact.',
          );
        }
        const pairKey = `${item.contactType.trim().toLowerCase()}::${item.value.trim()}`;
        if (seenPairs.has(pairKey)) {
          throw new ConflictException(
            `Duplicate contact in request: (${item.contactType}, ${item.value}).`,
          );
        }
        seenPairs.add(pairKey);
        await assertUniqueContacts(
          this.contactsModel,
          [{ contactType: item.contactType, value: item.value }],
          session,
        );
        await this.contactsModel.create(
          [
            {
              id: generatePublicId('CNT'),
              partyId,
              contactType: item.contactType,
              value: item.value,
              isPrimary: item.isPrimary ?? false,
            },
          ],
          sessionOptions,
        );
      }
    }
  }

  private async syncBankAccounts(
    partyId: Types.ObjectId,
    items: UpdateBankAccountDto[],
    session?: ClientSession,
  ): Promise<void> {
    const sessionOptions = session ? { session } : undefined;
    const seenNumbers = new Set<string>();

    for (const item of items) {
      if (item.id) {
        const existing = await this.findPartyChildById(
          this.bankAccountsModel,
          partyId,
          item.id,
          'Bank account',
          session,
        );
        const { id: _id, accountNumber, ...rest } = item;
        const updates = getChangedFields<BankAccount, BankAccount>(
          existing.toObject(),
          rest,
        );

        if (accountNumber !== undefined) {
          const trimmedNumber = accountNumber.trim();
          if (seenNumbers.has(trimmedNumber)) {
            throw new ConflictException(
              `Duplicate bank account number in request (ending in ${extractLast4(trimmedNumber)}).`,
            );
          }
          seenNumbers.add(trimmedNumber);

          let existingNumber: string | undefined;
          try {
            existingNumber = decryptSensitiveValue(
              existing.accountNumberEncrypted,
            ).trim();
          } catch {
            existingNumber = undefined;
          }

          if (existingNumber !== trimmedNumber) {
            const last4 = extractLast4(trimmedNumber);
            const candidates = await this.bankAccountsModel
              .find(
                { accountNumberLast4: last4, _id: { $ne: existing._id } },
                { accountNumberEncrypted: 1, accountNumberLast4: 1 },
                sessionOptions,
              )
              .lean<
                Array<{
                  accountNumberEncrypted: string;
                  accountNumberLast4: string;
                }>
              >()
              .exec();
            for (const candidate of candidates) {
              if (!candidate.accountNumberEncrypted) continue;
              try {
                if (
                  decryptSensitiveValue(
                    candidate.accountNumberEncrypted,
                  ).trim() === trimmedNumber
                ) {
                  throw new ConflictException(
                    `A bank account with account number ending in ${candidate.accountNumberLast4} already exists.`,
                  );
                }
              } catch (error) {
                if (error instanceof ConflictException) throw error;
              }
            }
            updates.accountNumberEncrypted =
              encryptSensitiveValue(trimmedNumber);
            updates.accountNumberLast4 = last4;
          }
        }

        if (Object.keys(updates).length === 0) continue;

        await this.bankAccountsModel
          .findByIdAndUpdate(
            existing._id,
            { $set: updates },
            {
              runValidators: true,
              ...(session ? { session } : {}),
            },
          )
          .exec();
      } else {
        if (
          !item.accountHolderName ||
          !item.bankName ||
          !item.accountNumber ||
          !item.ifscCode ||
          !item.branchName
        ) {
          throw new BadRequestException(
            'accountHolderName, bankName, accountNumber, ifscCode, and branchName are required when adding a new bank account.',
          );
        }
        const trimmedNumber = item.accountNumber.trim();
        if (seenNumbers.has(trimmedNumber)) {
          throw new ConflictException(
            `Duplicate bank account number in request (ending in ${extractLast4(trimmedNumber)}).`,
          );
        }
        seenNumbers.add(trimmedNumber);
        await assertUniqueBankAccounts(
          this.bankAccountsModel,
          [{ accountNumber: trimmedNumber }],
          session,
        );
        await this.bankAccountsModel.create(
          [
            {
              id: generatePublicId('BNK'),
              partyId,
              accountHolderName: item.accountHolderName,
              bankName: item.bankName,
              accountNumberEncrypted: encryptSensitiveValue(trimmedNumber),
              accountNumberLast4: extractLast4(trimmedNumber),
              ifscCode: item.ifscCode,
              branchName: item.branchName,
              accountType: item.accountType ?? BankAccountTypeEnum.CURRENT,
              verificationStatus: BankVerificationStatusEnum.PENDING,
              isPrimary: item.isPrimary ?? false,
            },
          ],
          sessionOptions,
        );
      }
    }
  }

  private async syncDocuments(
    partyId: Types.ObjectId,
    items: UpdateDocDto[],
    session?: ClientSession,
  ): Promise<void> {
    const sessionOptions = session ? { session } : undefined;
    const seenPairs = new Set<string>();

    for (const item of items) {
      if (item.id) {
        const existing = await this.findPartyChildById(
          this.docsModel,
          partyId,
          item.id,
          'Document',
          session,
        );
        const { id: _id, expiryDate, ...rest } = item;
        const updates = getChangedFields<Doc, Doc>(existing.toObject(), {
          ...rest,
          ...(expiryDate !== undefined
            ? { expiryDate: new Date(expiryDate) }
            : {}),
        });
        if (Object.keys(updates).length === 0) continue;

        const nextType = (updates.documentType ?? existing.documentType)
          .trim()
          .toLowerCase() as BusinessDocumentTypeEnum;
        const nextNumber = (updates.documentNumber ?? existing.documentNumber)
          .trim()
          .toUpperCase();
        const pairKey = `${nextType}::${nextNumber}`;
        if (seenPairs.has(pairKey)) {
          throw new ConflictException(
            `Duplicate document in request: (${nextType}, ${nextNumber}).`,
          );
        }
        seenPairs.add(pairKey);

        if (updates.documentType || updates.documentNumber) {
          const duplicate = await this.docsModel
            .findOne(
              {
                documentType: nextType,
                documentNumber: nextNumber,
                _id: { $ne: existing._id },
              },
              null,
              sessionOptions,
            )
            .exec();
          if (duplicate) {
            throw new ConflictException(
              `A document with type ${nextType} and number ${nextNumber} already exists.`,
            );
          }
        }

        await this.docsModel
          .findByIdAndUpdate(
            existing._id,
            { $set: updates },
            {
              runValidators: true,
              ...(session ? { session } : {}),
            },
          )
          .exec();
      } else {
        if (!item.documentType || !item.documentNumber || !item.documentUrl) {
          throw new BadRequestException(
            'documentType, documentNumber, and documentUrl are required when adding a new document.',
          );
        }
        const pairKey = `${item.documentType.trim().toLowerCase()}::${item.documentNumber.trim().toUpperCase()}`;
        if (seenPairs.has(pairKey)) {
          throw new ConflictException(
            `Duplicate document in request: (${item.documentType}, ${item.documentNumber}).`,
          );
        }
        seenPairs.add(pairKey);
        await assertUniqueDocuments(
          this.docsModel,
          [
            {
              documentType: item.documentType,
              documentNumber: item.documentNumber,
            },
          ],
          session,
        );
        await this.docsModel.create(
          [
            {
              id: generatePublicId('DOC'),
              partyId,
              documentType: item.documentType,
              documentNumber: item.documentNumber,
              documentUrl: item.documentUrl,
              ...(item.expiryDate
                ? { expiryDate: new Date(item.expiryDate) }
                : {}),
              verificationStatus: DocumentVerificationStatusEnum.PENDING,
            },
          ],
          sessionOptions,
        );
      }
    }
  }

  private async findPartyChildById<T extends object>(
    model: Model<T>,
    partyId: Types.ObjectId,
    id: string,
    label: string,
    session?: ClientSession,
  ) {
    return findScopedByIdOrPublicId(
      model,
      id,
      { partyId },
      label,
      session,
      `${label} with ID ${id} not found for this party`,
    );
  }

  private toSafeObject(doc: { toObject?: () => Record<string, unknown> }) {
    return typeof doc.toObject === 'function' ? doc.toObject() : { ...doc };
  }

  private sanitizeBankAccount(
    bankAccount: { toObject?: () => Record<string, unknown> },
  ) {
    const plain = this.toSafeObject(bankAccount);
    delete plain.accountNumberEncrypted;
    return plain;
  }
}
