import {
  ConflictException,
  Injectable,
  NotFoundException,
} from '@nestjs/common';
import { InjectModel } from '@nestjs/mongoose';
import { ClientSession, Model } from 'mongoose';
import { ORDER } from '@common/enums/order.enum';
import { AccessContext } from '@common/interfaces/authenticated.interface';
import { MetaResponse } from '@common/interfaces/response-format.interface';
import {
  assertOrganizationScopeMatch,
  assertOwnScopeMatch,
  getRequiredOrganizationScopeId,
  getRestrictedScope,
} from '@common/utils/access-scope.util';
import { encryptSensitiveValue, extractLast4 } from '@common/utils/crypto.util';
import { findByIdOrPublicId } from '@common/utils/mongo-lookup.util';
import { runWithOptionalSession } from '@common/utils/mongo-session.util';
import { getChangedFields } from '@common/utils/mongo-update.util';
import { generatePublicId } from '@common/utils/public-id';
import { escapeRegex, slugify } from '@common/utils/trim.util';
import {
  assertUniqueAddresses,
  assertUniqueBankAccounts,
  assertUniqueContacts,
  assertUniqueDocuments,
  formatDuplicateKeyMessage,
  isDuplicateKeyError,
} from '@common/utils/uniqueness.util';
import { PermissionScopeEnum } from '@module/roles/enums/permission-scope.enum';
import { User } from '@module/users/schemas/user.schema';
import { CreateAddressDto } from './dto/create-address.dto';
import { CreateBankAccountDto } from './dto/create-bank-account.dto';
import { CreateContactDto } from './dto/create-contact.dto';
import { CreateDocDto } from './dto/create-doc.dto';
import { CreatePartyDto } from './dto/create-party.dto';
import { QueryPartyDto } from './dto/query-party.dto';
import { UpdatePartyDto } from './dto/update-party.dto';
import { BankAccountTypeEnum, BankVerificationStatusEnum } from './enums/bank.enum';
import { DocumentVerificationStatusEnum } from './enums/document.enum';
import { PartySortByEnum } from './enums/party-sort.enum';
import { Address } from './schemas/address.schema';
import { BankAccount } from './schemas/bank-account.schema';
import { Contact } from './schemas/contact.schema';
import { Doc } from './schemas/doc.schema';
import { Party, PartyDocument } from './schemas/party.schema';

@Injectable()
export class PartiesService {
  constructor(
    @InjectModel(Party.name)
    private readonly partyModel: Model<Party>,
    @InjectModel(Address.name)
    private readonly addressModel: Model<Address>,
    @InjectModel(Contact.name)
    private readonly contactModel: Model<Contact>,
    @InjectModel(BankAccount.name)
    private readonly bankAccountModel: Model<BankAccount>,
    @InjectModel(Doc.name)
    private readonly docModel: Model<Doc>,
    @InjectModel(User.name)
    private readonly userModel: Model<User>,
  ) {}

  async create(dto: CreatePartyDto, actorUserId: string) {
    try {
      return await runWithOptionalSession(this.partyModel, async (session) => {
        const ownerUser = await this.resolveUser(actorUserId, session);
        const legalName = dto.legalName ?? dto.displayName;
        const slug = slugify(legalName);
        const existingParty = await this.partyModel
          .findOne(
            { slug, userId: ownerUser._id },
            null,
            session ? { session } : undefined,
          )
          .exec();
        if (existingParty) {
          throw new ConflictException(
            `A party with slug ${slug} already exists for this user.`,
          );
        }

        if (dto.addresses?.length) {
          await assertUniqueAddresses(
            this.addressModel,
            dto.addresses,
            undefined,
            session,
          );
        }
        if (dto.contacts?.length) {
          await assertUniqueContacts(this.contactModel, dto.contacts, session);
        }
        if (dto.bankAccounts?.length) {
          await assertUniqueBankAccounts(
            this.bankAccountModel,
            dto.bankAccounts,
            session,
          );
        }
        if (dto.documents?.length) {
          await assertUniqueDocuments(this.docModel, dto.documents, session);
        }

        const ownerParty = ownerUser.partyId
          ? await this.partyModel
              .findById(
                ownerUser.partyId,
                { organizationId: 1 },
                session ? { session } : undefined,
              )
              .lean()
              .exec()
          : null;

        const [party] = await this.partyModel.create(
        [
          {
            id: generatePublicId('PTY'),
            partyType: dto.partyType,
            displayName: dto.displayName,
            legalName,
            slug,
            ...(dto.imageUrl ? { imageUrl: dto.imageUrl } : {}),
            userId: ownerUser._id,
            ...(ownerParty?.organizationId
              ? { organizationId: ownerParty.organizationId }
              : {}),
          },
        ],
        session ? { session } : undefined,
      );

      const insertOptions = session ? { session } : {};

      const addresses = dto.addresses?.length
        ? await this.addressModel.insertMany(
            dto.addresses.map((address) => ({
              id: generatePublicId('ADR'),
              partyId: party._id,
              addressType: address.addressType,
              addressLine1: address.addressLine1,
              ...(address.addressLine2 ? { addressLine2: address.addressLine2 } : {}),
              ...(address.landmark ? { landmark: address.landmark } : {}),
              city: address.city,
              state: address.state,
              country: address.country,
              postalCode: address.postalCode,
              ...(address.latitude !== undefined ? { latitude: address.latitude } : {}),
              ...(address.longitude !== undefined ? { longitude: address.longitude } : {}),
              isPrimary: address.isPrimary ?? false,
            })),
            insertOptions,
          )
        : [];

      const contacts = dto.contacts?.length
        ? await this.contactModel.insertMany(
            dto.contacts.map((contact) => ({
              id: generatePublicId('CNT'),
              partyId: party._id,
              contactType: contact.contactType,
              value: contact.value,
              isPrimary: contact.isPrimary ?? false,
            })),
            insertOptions,
          )
        : [];

      const bankAccounts = dto.bankAccounts?.length
        ? await this.bankAccountModel.insertMany(
            dto.bankAccounts.map((bank) => ({
              id: generatePublicId('BNK'),
              partyId: party._id,
              accountHolderName: bank.accountHolderName,
              bankName: bank.bankName,
              accountNumberEncrypted: encryptSensitiveValue(bank.accountNumber),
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

      const documents = dto.documents?.length
        ? await this.docModel.insertMany(
            dto.documents.map((doc) => ({
              id: generatePublicId('DOC'),
              partyId: party._id,
              documentType: doc.documentType,
              documentNumber: doc.documentNumber,
              documentUrl: doc.documentUrl,
              ...(doc.expiryDate ? { expiryDate: new Date(doc.expiryDate) } : {}),
              verificationStatus: DocumentVerificationStatusEnum.PENDING,
            })),
            insertOptions,
          )
        : [];

      return {
        ...this.toSafeObject(party),
        addresses,
        contacts,
        bankAccounts: bankAccounts.map((bank) => this.sanitizeBankAccount(bank)),
        documents,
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
    query: QueryPartyDto = {},
    accessContext?: AccessContext,
  ): Promise<{ data: Record<string, unknown>[]; meta: MetaResponse }> {
    const {
      page = 1,
      limit = 10,
      search,
      partyType,
      sortBy = PartySortByEnum.CREATED_AT,
      orderBy = ORDER.DESC,
    } = query;

    const currentPage = Math.max(1, Number(page) || 1);
    const pageSize = Math.min(100, Math.max(1, Number(limit) || 10));
    const skip = (currentPage - 1) * pageSize;

    const filter: Record<string, unknown> = {};
    const listScope = getRestrictedScope(accessContext);
    if (accessContext && listScope === PermissionScopeEnum.ORG) {
      filter.organizationId = getRequiredOrganizationScopeId(accessContext);
    } else if (accessContext && listScope === PermissionScopeEnum.OWN) {
      const actor = await this.resolveUser(accessContext.userId);
      filter.userId = actor._id;
    }
    if (partyType) {
      filter.partyType = partyType;
    }
    if (search) {
      const regex = new RegExp(escapeRegex(search), 'i');
      filter.$or = [
        { displayName: regex },
        { legalName: regex },
        { slug: regex },
      ];
    }

    const allowedSortFields = Object.values(PartySortByEnum);
    const safeSortBy = allowedSortFields.includes(sortBy)
      ? sortBy
      : PartySortByEnum.CREATED_AT;
    const sortDirection = orderBy === ORDER.ASC ? 1 : -1;

    const [items, total] = await Promise.all([
      this.partyModel
        .find(filter)
        .sort({ [safeSortBy]: sortDirection })
        .skip(skip)
        .limit(pageSize)
        .lean()
        .exec(),
      this.partyModel.countDocuments(filter).exec(),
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

  async findOne(id: string, accessContext?: AccessContext) {
    const party = await this.findPartyDocument(id);
    const scope = getRestrictedScope(accessContext);
    if (accessContext && scope === PermissionScopeEnum.ORG) {
      assertOrganizationScopeMatch(
        accessContext,
        party.organizationId,
        'parties',
      );
    } else if (accessContext && scope === PermissionScopeEnum.OWN) {
      const actor = await this.resolveUser(accessContext.userId);
      assertOwnScopeMatch(
        party.userId.toString() === actor._id.toString(),
        'party',
      );
    }
    const [addresses, contacts, bankAccounts, documents] = await Promise.all([
      this.addressModel.find({ partyId: party._id }).lean().exec(),
      this.contactModel.find({ partyId: party._id }).lean().exec(),
      this.bankAccountModel
        .find({ partyId: party._id })
        .select('-accountNumberEncrypted')
        .lean()
        .exec(),
      this.docModel.find({ partyId: party._id }).lean().exec(),
    ]);

    return {
      ...this.toSafeObject(party),
      addresses,
      contacts,
      bankAccounts,
      documents,
    };
  }

  async update(id: string, dto: UpdatePartyDto) {
    try {
      return await runWithOptionalSession(this.partyModel, async (session) => {
        const options = session ? { session } : undefined;
        const party = await this.findPartyDocument(id, session);
        const updates = getChangedFields<Party, Party>(party.toObject(), {
          ...dto,
          slug:
            dto.legalName !== undefined ? slugify(dto.legalName) : undefined,
        });
        if (Object.keys(updates).length === 0) {
          return party;
        }

        if (updates.slug) {
          const duplicateParty = await this.partyModel
            .findOne(
              {
                slug: updates.slug,
                userId: party.userId,
                _id: { $ne: party._id },
              },
              null,
              options,
            )
            .exec();
          if (duplicateParty) {
            throw new ConflictException(
              `A party with slug ${updates.slug} already exists for this user.`,
            );
          }
        }

        const updated = await this.partyModel
          .findByIdAndUpdate(
            party._id,
            { $set: updates },
            {
              returnDocument: 'after',
              runValidators: true,
              ...(session ? { session } : {}),
            },
          )
          .exec();

        if (!updated) {
          throw new NotFoundException(`Party with ID ${id} not found`);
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

  async remove(id: string): Promise<{ deleted: true; id: string }> {
    return runWithOptionalSession(this.partyModel, async (session) => {
      const party = await this.findPartyDocument(id, session);
      const options = session ? { session } : undefined;
      // Execute sequentially so writes never race on the same transaction session.
      await this.addressModel.deleteMany({ partyId: party._id }, options).exec();
      await this.contactModel.deleteMany({ partyId: party._id }, options).exec();
      await this.bankAccountModel
        .deleteMany({ partyId: party._id }, options)
        .exec();
      await this.docModel.deleteMany({ partyId: party._id }, options).exec();
      await this.partyModel.findByIdAndDelete(party._id, options).exec();
      return { deleted: true as const, id: party.id };
    });
  }

  async addAddress(partyId: string, dto: CreateAddressDto) {
    try {
      return await runWithOptionalSession(this.partyModel, async (session) => {
        const party = await this.findPartyDocument(partyId, session);
        await assertUniqueAddresses(this.addressModel, [dto], party._id, session);
        const [address] = await this.addressModel.create(
          [
            {
              id: generatePublicId('ADR'),
              partyId: party._id,
              addressType: dto.addressType,
              addressLine1: dto.addressLine1,
              ...(dto.addressLine2 ? { addressLine2: dto.addressLine2 } : {}),
              ...(dto.landmark ? { landmark: dto.landmark } : {}),
              city: dto.city,
              state: dto.state,
              country: dto.country,
              postalCode: dto.postalCode,
              ...(dto.latitude !== undefined ? { latitude: dto.latitude } : {}),
              ...(dto.longitude !== undefined
                ? { longitude: dto.longitude }
                : {}),
              isPrimary: dto.isPrimary ?? false,
            },
          ],
          session ? { session } : undefined,
        );
        return address;
      });
    } catch (error) {
      if (isDuplicateKeyError(error)) {
        throw new ConflictException(
          formatDuplicateKeyMessage(
            error,
            'An address with the same latitude and longitude already exists for this party.',
          ),
        );
      }
      throw error;
    }
  }

  async addContact(partyId: string, dto: CreateContactDto) {
    try {
      return await runWithOptionalSession(this.partyModel, async (session) => {
        const party = await this.findPartyDocument(partyId, session);
        await assertUniqueContacts(this.contactModel, [dto], session);
        const [contact] = await this.contactModel.create(
          [
            {
              id: generatePublicId('CNT'),
              partyId: party._id,
              contactType: dto.contactType,
              value: dto.value,
              isPrimary: dto.isPrimary ?? false,
            },
          ],
          session ? { session } : undefined,
        );
        return contact;
      });
    } catch (error) {
      if (isDuplicateKeyError(error)) {
        throw new ConflictException(
          formatDuplicateKeyMessage(
            error,
            'A contact with the same contactType and value already exists.',
          ),
        );
      }
      throw error;
    }
  }

  async addBankAccount(partyId: string, dto: CreateBankAccountDto) {
    return runWithOptionalSession(this.partyModel, async (session) => {
      const party = await this.findPartyDocument(partyId, session);
      await assertUniqueBankAccounts(this.bankAccountModel, [dto], session);
      const [bankAccount] = await this.bankAccountModel.create(
        [
          {
            id: generatePublicId('BNK'),
            partyId: party._id,
            accountHolderName: dto.accountHolderName,
            bankName: dto.bankName,
            accountNumberEncrypted: encryptSensitiveValue(dto.accountNumber),
            accountNumberLast4: extractLast4(dto.accountNumber),
            ifscCode: dto.ifscCode,
            branchName: dto.branchName,
            accountType: dto.accountType ?? BankAccountTypeEnum.CURRENT,
            verificationStatus: BankVerificationStatusEnum.PENDING,
            isPrimary: dto.isPrimary ?? false,
          },
        ],
        session ? { session } : undefined,
      );
      return this.sanitizeBankAccount(bankAccount);
    });
  }

  async addDocument(partyId: string, dto: CreateDocDto) {
    try {
      return await runWithOptionalSession(this.partyModel, async (session) => {
        const party = await this.findPartyDocument(partyId, session);
        await assertUniqueDocuments(this.docModel, [dto], session);
        const [doc] = await this.docModel.create(
          [
            {
              id: generatePublicId('DOC'),
              partyId: party._id,
              documentType: dto.documentType,
              documentNumber: dto.documentNumber,
              documentUrl: dto.documentUrl,
              ...(dto.expiryDate ? { expiryDate: new Date(dto.expiryDate) } : {}),
              verificationStatus: DocumentVerificationStatusEnum.PENDING,
            },
          ],
          session ? { session } : undefined,
        );
        return doc;
      });
    } catch (error) {
      if (isDuplicateKeyError(error)) {
        throw new ConflictException(
          formatDuplicateKeyMessage(
            error,
            'A document with the same documentType and documentNumber already exists.',
          ),
        );
      }
      throw error;
    }
  }

  private async findPartyDocument(
    id: string,
    session?: ClientSession,
  ): Promise<PartyDocument> {
    return findByIdOrPublicId(this.partyModel, id, 'Party', session);
  }

  private async resolveUser(id: string, session?: ClientSession) {
    return findByIdOrPublicId(this.userModel, id, 'User', session);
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
