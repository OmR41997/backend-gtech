import {
  BadRequestException,
  ForbiddenException,
  NotFoundException,
} from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { getModelToken } from '@nestjs/mongoose';
import { Test, TestingModule } from '@nestjs/testing';
import { Types } from 'mongoose';
import { ModuleEnum } from '@common/enums/module.enum';
import { StatusEnum } from '@common/enums/status.enum';
import { AccessContext } from '@common/interfaces/authenticated.interface';
import { ProfileResourceEnum } from '../auth/enums/profile-resource.enum';
import { OrganizationTypeEnum } from '../organizations/enums/organization-type.enum';
import { Organization } from '../organizations/schemas/organization.schema';
import { encryptSensitiveValue } from '@common/utils/crypto.util';
import { BankAccountTypeEnum } from '../parties/enums/bank.enum';
import { BusinessDocumentTypeEnum } from '../parties/enums/document.enum';
import { AddressTypeEnum, ContactTypeEnum, PartyTypeEnum } from '../parties/enums/party.enum';
import { Address } from '../parties/schemas/address.schema';
import { BankAccount } from '../parties/schemas/bank-account.schema';
import { Contact } from '../parties/schemas/contact.schema';
import { Doc } from '../parties/schemas/doc.schema';
import { Party } from '../parties/schemas/party.schema';
import { Policy } from '../policies/schemas/policy.schema';
import { PermissionScopeEnum } from '../roles/enums/permission-scope.enum';
import { RoleCodeEnum } from '../roles/enums/role.enum';
import { Role } from '../roles/schemas/role.schema';
import { User } from './schemas/user.schema';
import { UsersService } from './users.service';

describe('UsersService', () => {
  let service: UsersService;
  let userModel: {
    findOne: jest.Mock;
    findById: jest.Mock;
    findByIdAndUpdate: jest.Mock;
    aggregate: jest.Mock;
    create: jest.Mock;
    updateOne: jest.Mock;
  };
  let roleModel: {
    findOne: jest.Mock;
    findById: jest.Mock;
    create: jest.Mock;
    updateOne: jest.Mock;
    updateMany: jest.Mock;
  };
  let partyModel: {
    findOne: jest.Mock;
    findById: jest.Mock;
    findByIdAndUpdate: jest.Mock;
    create: jest.Mock;
  };
  let organizationModel: {
    findOne: jest.Mock;
    findById: jest.Mock;
    findByIdAndUpdate: jest.Mock;
    create: jest.Mock;
  };
  let addressModel: {
    findOne: jest.Mock;
    findByIdAndUpdate: jest.Mock;
    findByIdAndDelete: jest.Mock;
    create: jest.Mock;
    insertMany: jest.Mock;
  };
  let contactModel: {
    findOne: jest.Mock;
    findByIdAndUpdate: jest.Mock;
    findByIdAndDelete: jest.Mock;
    create: jest.Mock;
    insertMany: jest.Mock;
  };
  let bankAccountModel: {
    find: jest.Mock;
    findOne: jest.Mock;
    findByIdAndUpdate: jest.Mock;
    findByIdAndDelete: jest.Mock;
    create: jest.Mock;
    insertMany: jest.Mock;
  };
  let docModel: {
    findOne: jest.Mock;
    findByIdAndUpdate: jest.Mock;
    findByIdAndDelete: jest.Mock;
    create: jest.Mock;
    insertMany: jest.Mock;
  };
  let policyModel: {
    find: jest.Mock;
  };

  beforeEach(async () => {
    const mockFindOne = (result: unknown) => ({
      exec: jest.fn().mockResolvedValue(result),
      lean: jest.fn().mockReturnValue({
        exec: jest.fn().mockResolvedValue(result),
      }),
    });
    const mockFind = (results: unknown[]) => ({
      lean: jest.fn().mockReturnValue({
        exec: jest.fn().mockResolvedValue(results),
      }),
    });

    userModel = {
      findOne: jest.fn().mockReturnValue(mockFindOne(null)),
      findById: jest.fn().mockReturnValue(mockFindOne(null)),
      findByIdAndUpdate: jest.fn().mockReturnValue({
        select: jest.fn().mockReturnValue({
          exec: jest.fn().mockResolvedValue(null),
        }),
      }),
      aggregate: jest.fn().mockResolvedValue([{ data: [], totalCount: [] }]),
      create: jest.fn().mockImplementation(async ([doc]) => [
        {
          ...doc,
          _id: new Types.ObjectId(),
          save: jest.fn().mockResolvedValue(undefined),
        },
      ]),
      updateOne: jest.fn().mockReturnValue({
        exec: jest.fn().mockResolvedValue({ matchedCount: 1 }),
      }),
    };
    roleModel = {
      findOne: jest.fn().mockReturnValue(mockFindOne(null)),
      findById: jest.fn().mockReturnValue(mockFindOne(null)),
      create: jest.fn().mockImplementation(async ([doc]) => [
        {
          ...doc,
          _id: new Types.ObjectId(),
        },
      ]),
      updateOne: jest.fn().mockReturnValue({
        exec: jest.fn().mockResolvedValue({ matchedCount: 1 }),
      }),
      updateMany: jest.fn().mockReturnValue({
        exec: jest.fn().mockResolvedValue({ matchedCount: 1 }),
      }),
    };
    partyModel = {
      findOne: jest.fn().mockReturnValue(mockFindOne(null)),
      findById: jest.fn().mockReturnValue(mockFindOne(null)),
      findByIdAndUpdate: jest.fn().mockReturnValue(mockFindOne(null)),
      create: jest.fn().mockImplementation(async ([doc]) => [
        {
          ...doc,
          _id: new Types.ObjectId(),
          save: jest.fn().mockResolvedValue(undefined),
        },
      ]),
    };
    organizationModel = {
      findOne: jest.fn().mockReturnValue(mockFindOne(null)),
      findById: jest.fn().mockReturnValue(mockFindOne(null)),
      findByIdAndUpdate: jest.fn().mockReturnValue(mockFindOne(null)),
      create: jest.fn().mockImplementation(async ([doc]) => [
        {
          ...doc,
          _id: new Types.ObjectId(),
        },
      ]),
    };
    addressModel = {
      findOne: jest.fn().mockReturnValue(mockFindOne(null)),
      findByIdAndUpdate: jest.fn().mockReturnValue(mockFindOne(null)),
      findByIdAndDelete: jest.fn().mockReturnValue(mockFindOne(null)),
      create: jest.fn().mockImplementation(async ([doc]) => [
        { ...doc, _id: new Types.ObjectId() },
      ]),
      insertMany: jest.fn().mockImplementation(async (docs) => docs),
    };
    contactModel = {
      findOne: jest.fn().mockReturnValue(mockFindOne(null)),
      findByIdAndUpdate: jest.fn().mockReturnValue(mockFindOne(null)),
      findByIdAndDelete: jest.fn().mockReturnValue(mockFindOne(null)),
      create: jest.fn().mockImplementation(async ([doc]) => [
        { ...doc, _id: new Types.ObjectId() },
      ]),
      insertMany: jest.fn().mockImplementation(async (docs) => docs),
    };
    bankAccountModel = {
      find: jest.fn().mockReturnValue(mockFind([])),
      findOne: jest.fn().mockReturnValue(mockFindOne(null)),
      findByIdAndUpdate: jest.fn().mockReturnValue(mockFindOne(null)),
      findByIdAndDelete: jest.fn().mockReturnValue(mockFindOne(null)),
      create: jest.fn().mockImplementation(async ([doc]) => [
        { ...doc, _id: new Types.ObjectId() },
      ]),
      insertMany: jest.fn().mockImplementation(async (docs) => docs),
    };
    docModel = {
      findOne: jest.fn().mockReturnValue(mockFindOne(null)),
      findByIdAndUpdate: jest.fn().mockReturnValue(mockFindOne(null)),
      findByIdAndDelete: jest.fn().mockReturnValue(mockFindOne(null)),
      create: jest.fn().mockImplementation(async ([doc]) => [
        { ...doc, _id: new Types.ObjectId() },
      ]),
      insertMany: jest.fn().mockImplementation(async (docs) => docs),
    };
    policyModel = {
      find: jest.fn().mockReturnValue(mockFindOne([])),
    };

    const module: TestingModule = await Test.createTestingModule({
      providers: [
        UsersService,
        { provide: getModelToken(User.name), useValue: userModel },
        { provide: getModelToken(Role.name), useValue: roleModel },
        { provide: getModelToken(Party.name), useValue: partyModel },
        {
          provide: getModelToken(Organization.name),
          useValue: organizationModel,
        },
        { provide: getModelToken(Address.name), useValue: addressModel },
        { provide: getModelToken(Contact.name), useValue: contactModel },
        {
          provide: getModelToken(BankAccount.name),
          useValue: bankAccountModel,
        },
        { provide: getModelToken(Doc.name), useValue: docModel },
        { provide: getModelToken(Policy.name), useValue: policyModel },
        {
          provide: ConfigService,
          useValue: new ConfigService({ bcrypt: { saltRounds: 4 } }),
        },
      ],
    }).compile();

    service = module.get<UsersService>(UsersService);
  });

  it('should be defined', () => {
    expect(service).toBeDefined();
  });

  it('creates user, role, party, organization, and child records behind the scenes', async () => {
    const result = await service.create(
      {
        email: 'Vendor@Example.com',
        password: 'Password@123',
        name: 'Om Rathore',
        role: { roleCode: RoleCodeEnum.VENDOR, name: 'Vendor Partner' },
        party: {
          partyType: PartyTypeEnum.BUSINESS,
          displayName: 'Acme Corp',
        },
        organization: {
          name: 'Acme Corp',
          type: OrganizationTypeEnum.VENDOR,
        },
        addresses: [
          {
            addressType: AddressTypeEnum.REGISTERED,
            addressLine1: '123 MG Road',
            city: 'Bengaluru',
            state: 'Karnataka',
            country: 'India',
            postalCode: '560001',
          },
        ],
        contacts: [
          {
            contactType: ContactTypeEnum.PHONE,
            value: '+919876543210',
          },
        ],
        bankAccounts: [
          {
            accountHolderName: 'Acme Corp',
            bankName: 'HDFC Bank',
            accountNumber: '123456789012',
            ifscCode: 'HDFC0001234',
            branchName: 'MG Road',
          },
        ],
      },
      { disallowSuperAdmin: true },
    );

    expect(result.id).toMatch(/^USR-/);
    expect(result.email).toBe('vendor@example.com');
    expect(result.status).toBe(StatusEnum.INACTIVE);
    expect(result.role).toMatchObject({
      roleCode: RoleCodeEnum.VENDOR,
      name: 'Vendor Partner',
      slug: 'vendor-partner',
    });
    expect(result.party).toMatchObject({
      displayName: 'Acme Corp',
      legalName: 'Acme Corp',
      slug: 'acme-corp',
      partyType: PartyTypeEnum.BUSINESS,
    });
    expect(result.organization).toMatchObject({
      name: 'Acme Corp',
      slug: 'acme-corp',
      code: 'ACME_CORP',
      type: OrganizationTypeEnum.VENDOR,
      status: StatusEnum.INACTIVE,
    });
    expect(result.bankAccounts[0].accountNumberLast4).toBe('9012');
    expect(result.bankAccounts[0].accountNumberEncrypted).toBeUndefined();
    expect(bankAccountModel.insertMany).toHaveBeenCalledWith(
      expect.arrayContaining([
        expect.objectContaining({
          accountNumberLast4: '9012',
          accountNumberEncrypted: expect.not.stringContaining('123456789012'),
        }),
      ]),
      {},
    );
  });

  it('forbids super-admin self registration', async () => {
    await expect(
      service.create(
        {
          email: 'evil@example.com',
          password: 'Password@123',
          role: { roleCode: RoleCodeEnum.SUPER_ADMIN, name: 'Super Admin' },
        },
        { disallowSuperAdmin: true },
      ),
    ).rejects.toBeInstanceOf(ForbiddenException);
  });

  it('requires party/name/organization when supplying addresses without profile info', async () => {
    await expect(
      service.create({
        email: 'user@example.com',
        password: 'Password@123',
        addresses: [
          {
            addressType: AddressTypeEnum.RESIDENTIAL,
            addressLine1: '1 Main St',
            city: 'Pune',
            state: 'MH',
            country: 'India',
            postalCode: '411001',
          },
        ],
      }),
    ).rejects.toBeInstanceOf(BadRequestException);
  });

  it('propagates MongoDB session to all reads and writes on replica sets', async () => {
    const fakeSession = {
      withTransaction: jest.fn(async (fn: () => Promise<void>) => fn()),
      endSession: jest.fn().mockResolvedValue(undefined),
    };
    (userModel as Record<string, unknown>).db = {
      getClient: () => ({
        topology: {
          description: {
            type: 'ReplicaSetWithPrimary',
            logicalSessionTimeoutMinutes: 30,
          },
        },
      }),
      startSession: jest.fn().mockResolvedValue(fakeSession),
    };

    await service.create({
      email: 'tx@example.com',
      password: 'Password@123',
      name: 'Tx User',
      role: { roleCode: RoleCodeEnum.VENDOR, name: 'Tx Vendor' },
      organization: { name: 'Tx Org', type: OrganizationTypeEnum.VENDOR },
      contacts: [{ contactType: ContactTypeEnum.PHONE, value: '+919876543299' }],
    });

    expect(fakeSession.withTransaction).toHaveBeenCalledTimes(1);
    expect(fakeSession.endSession).toHaveBeenCalledTimes(1);
    expect(userModel.findOne).toHaveBeenCalledWith(
      { email: 'tx@example.com' },
      null,
      { session: fakeSession },
    );
    expect(userModel.create).toHaveBeenCalledWith(expect.any(Array), {
      session: fakeSession,
    });
    expect(roleModel.create).toHaveBeenCalledWith(expect.any(Array), {
      session: fakeSession,
    });
    expect(partyModel.create).toHaveBeenCalledWith(expect.any(Array), {
      session: fakeSession,
    });
    expect(organizationModel.create).toHaveBeenCalledWith(expect.any(Array), {
      session: fakeSession,
    });
    expect(contactModel.insertMany).toHaveBeenCalledWith(expect.any(Array), {
      session: fakeSession,
    });
  });

  it('hashes passwords using configured bcrypt.saltRounds', async () => {
    await service.create({
      email: 'salt@example.com',
      password: 'Password@123',
      name: 'Salt User',
    });

    expect(userModel.create).toHaveBeenCalledWith(
      [
        expect.objectContaining({
          email: 'salt@example.com',
          password: expect.stringMatching(/^\$2[aby]\$04\$/),
        }),
      ],
      undefined,
    );
  });

  it('selects only password credential fields in findPasswordCredentialsById', async () => {
    const credentialRecord = {
      _id: new Types.ObjectId(),
      id: 'USR-123',
      status: StatusEnum.ACTIVE,
      password: 'hashed-password',
    };
    const leanExec = jest.fn().mockResolvedValue(credentialRecord);
    userModel.findOne.mockReturnValueOnce({
      lean: jest.fn().mockReturnValue({ exec: leanExec }),
    });

    const result = await service.findPasswordCredentialsById('USR-123');

    expect(userModel.findOne).toHaveBeenCalledWith(
      { id: 'USR-123' },
      { _id: 1, id: 1, status: 1, password: 1 },
      undefined,
    );
    expect(result).toEqual(credentialRecord);
  });

  it('updates only the hashed password field in updatePasswordHash', async () => {
    await service.updatePasswordHash('USR-123', 'pre-hashed-password');

    expect(userModel.updateOne).toHaveBeenCalledWith(
      { id: 'USR-123' },
      {
        $set: {
          password: 'pre-hashed-password',
        },
      },
      { runValidators: true },
    );
  });

  it('updates only the hashed password field in updatePassword', async () => {
    await service.updatePassword('USR-123', 'NewPass@1234');

    expect(userModel.updateOne).toHaveBeenCalledWith(
      { id: 'USR-123' },
      {
        $set: {
          password: expect.stringMatching(/^\$2[aby]\$04\$/),
        },
      },
      { runValidators: true },
    );
  });

  it('assigns an existing role to a user using $addToSet', async () => {
    const userId = new Types.ObjectId();
    const roleId = new Types.ObjectId();
    userModel.findOne.mockReturnValueOnce({
      exec: jest.fn().mockResolvedValue({
        _id: userId,
        id: 'USR-1',
        email: 'staff@example.com',
        roleId: [],
      }),
    });
    roleModel.findOne.mockReturnValueOnce({
      exec: jest.fn().mockResolvedValue({
        _id: roleId,
        id: 'ROLE-1',
        rolecode: RoleCodeEnum.SUB_VENDOR,
        name: 'Sub Vendor',
        status: StatusEnum.ACTIVE,
      }),
    });
    userModel.findByIdAndUpdate.mockReturnValueOnce({
      select: jest.fn().mockReturnValue({
        exec: jest.fn().mockResolvedValue({
          _id: userId,
          id: 'USR-1',
          email: 'staff@example.com',
          roleId: [roleId],
        }),
      }),
    });

    const result = await service.assignRole('USR-1', { roleId: 'ROLE-1' });

    expect(userModel.findByIdAndUpdate).toHaveBeenCalledWith(
      userId,
      { $addToSet: { roleId } },
      { returnDocument: 'after', runValidators: true },
    );
    expect(roleModel.updateOne).toHaveBeenCalledWith(
      { _id: roleId },
      { $set: { userId } },
      undefined,
    );
    expect(result).toEqual({
      id: 'USR-1',
      email: 'staff@example.com',
      roleIds: [roleId.toString()],
      assignedRole: {
        id: 'ROLE-1',
        roleCode: RoleCodeEnum.SUB_VENDOR,
        name: 'Sub Vendor',
        status: StatusEnum.ACTIVE,
      },
    });
  });

  it('blocks non-super-admins from assigning the super-admin role', async () => {
    const userId = new Types.ObjectId();
    const partyId = new Types.ObjectId();
    const orgId = new Types.ObjectId();
    const roleId = new Types.ObjectId();
    userModel.findOne.mockReturnValueOnce({
      exec: jest.fn().mockResolvedValue({
        _id: userId,
        id: 'USR-1',
        email: 'staff@example.com',
        partyId,
      }),
    });
    partyModel.findById.mockReturnValueOnce({
      lean: jest.fn().mockReturnValue({
        exec: jest.fn().mockResolvedValue({
          _id: partyId,
          organizationId: orgId,
        }),
      }),
    });
    roleModel.findOne.mockReturnValueOnce({
      exec: jest.fn().mockResolvedValue({
        _id: roleId,
        id: 'ROLE-SA',
        rolecode: RoleCodeEnum.SUPER_ADMIN,
        name: 'Super Admin',
        status: StatusEnum.ACTIVE,
      }),
    });

    await expect(
      service.assignRole(
        'USR-1',
        { roleId: 'super-admin' },
        {
          userId: 'USR-VENDOR',
          organizationId: orgId.toString(),
          role: { id: 'r1', code: RoleCodeEnum.VENDOR, name: 'Vendor' },
          permission: {
            module: ModuleEnum.USERS,
            actions: ['update'],
            scope: PermissionScopeEnum.ORG,
          },
        },
      ),
    ).rejects.toThrow(
      'Only a super-admin can assign, reassign, or remove the super-admin role.',
    );
  });

  it('reassigns and deduplicates user roles using $set', async () => {
    const userId = new Types.ObjectId();
    const roleAId = new Types.ObjectId();
    const roleBId = new Types.ObjectId();
    const roleA = {
      _id: roleAId,
      id: 'ROLE-A',
      rolecode: RoleCodeEnum.SUB_VENDOR,
      name: 'Sub Vendor',
      status: StatusEnum.ACTIVE,
    };
    const roleB = {
      _id: roleBId,
      id: 'ROLE-B',
      rolecode: RoleCodeEnum.AFFILIATE,
      name: 'Affiliate',
      status: StatusEnum.INACTIVE,
    };

    userModel.findOne.mockReturnValueOnce({
      exec: jest.fn().mockResolvedValue({
        _id: userId,
        id: 'USR-1',
        email: 'staff@example.com',
      }),
    });
    roleModel.findOne
      .mockReturnValueOnce({ exec: jest.fn().mockResolvedValue(roleA) })
      .mockReturnValueOnce({ exec: jest.fn().mockResolvedValue(roleA) })
      .mockReturnValueOnce({ exec: jest.fn().mockResolvedValue(roleB) });
    userModel.findByIdAndUpdate.mockReturnValueOnce({
      select: jest.fn().mockReturnValue({
        exec: jest.fn().mockResolvedValue({
          _id: userId,
          id: 'USR-1',
          email: 'staff@example.com',
          roleId: [roleAId, roleBId],
        }),
      }),
    });

    const result = await service.reassignRoles('USR-1', {
      roleIds: ['ROLE-A', 'sub-vendor', 'ROLE-B'],
    });

    expect(userModel.findByIdAndUpdate).toHaveBeenCalledWith(
      userId,
      { $set: { roleId: [roleAId, roleBId] } },
      { returnDocument: 'after', runValidators: true },
    );
    expect(roleModel.updateMany).toHaveBeenCalledWith(
      { _id: { $in: [roleAId, roleBId] } },
      { $set: { userId } },
      undefined,
    );
    expect(result.roles).toHaveLength(2);
  });

  it('removes an assigned role using $pull and errors if not assigned', async () => {
    const userId = new Types.ObjectId();
    const roleId = new Types.ObjectId();
    const role = {
      _id: roleId,
      id: 'ROLE-1',
      rolecode: RoleCodeEnum.SUB_VENDOR,
      name: 'Sub Vendor',
      status: StatusEnum.ACTIVE,
      userId,
    };

    userModel.findOne.mockReturnValueOnce({
      exec: jest.fn().mockResolvedValue({
        _id: userId,
        id: 'USR-1',
        email: 'staff@example.com',
        roleId: [],
      }),
    });
    roleModel.findOne.mockReturnValueOnce({
      exec: jest.fn().mockResolvedValue(role),
    });

    await expect(service.removeRole('USR-1', 'ROLE-1')).rejects.toBeInstanceOf(
      NotFoundException,
    );

    userModel.findOne.mockReturnValueOnce({
      exec: jest.fn().mockResolvedValue({
        _id: userId,
        id: 'USR-1',
        email: 'staff@example.com',
        roleId: [roleId],
      }),
    });
    roleModel.findOne.mockReturnValueOnce({
      exec: jest.fn().mockResolvedValue(role),
    });
    userModel.findByIdAndUpdate.mockReturnValueOnce({
      select: jest.fn().mockReturnValue({
        exec: jest.fn().mockResolvedValue({
          _id: userId,
          id: 'USR-1',
          email: 'staff@example.com',
          roleId: [],
        }),
      }),
    });

    const removed = await service.removeRole('USR-1', 'ROLE-1');

    expect(userModel.findByIdAndUpdate).toHaveBeenCalledWith(
      userId,
      { $pull: { roleId } },
      { returnDocument: 'after', runValidators: true },
    );
    expect(roleModel.updateOne).toHaveBeenCalledWith(
      { _id: roleId, userId },
      { $unset: { userId: '' } },
      undefined,
    );
    expect(removed).toEqual({
      id: 'USR-1',
      email: 'staff@example.com',
      removedRoleId: 'ROLE-1',
      roleIds: [],
    });
  });

  it('updates an existing organization resolved from party.organizationId', async () => {
    const userId = new Types.ObjectId();
    const partyId = new Types.ObjectId();
    const orgId = new Types.ObjectId();
    const userDoc = {
      _id: userId,
      id: 'USR-1',
      email: 'owner@example.com',
      partyId,
      toObject: () => ({
        _id: userId,
        id: 'USR-1',
        email: 'owner@example.com',
        partyId,
      }),
    };

    userModel.findOne.mockReturnValueOnce({
      exec: jest.fn().mockResolvedValue(userDoc),
    });
    userModel.findOne.mockReturnValueOnce({
      select: jest.fn().mockReturnValue({
        lean: jest.fn().mockReturnValue({
          exec: jest.fn().mockResolvedValue({
            _id: userId,
            id: 'USR-1',
            email: 'owner@example.com',
            partyId,
          }),
        }),
      }),
    });
    partyModel.findById.mockReturnValueOnce({
      lean: jest.fn().mockReturnValue({
        exec: jest.fn().mockResolvedValue({
          _id: partyId,
          organizationId: orgId,
        }),
      }),
    });
    organizationModel.findById.mockReturnValueOnce({
      exec: jest.fn().mockResolvedValue({
        _id: orgId,
        name: 'Old Org',
        slug: 'old-org',
        code: 'OLD_ORG',
        type: OrganizationTypeEnum.VENDOR,
        toObject: () => ({
          _id: orgId,
          name: 'Old Org',
          slug: 'old-org',
          code: 'OLD_ORG',
          type: OrganizationTypeEnum.VENDOR,
        }),
      }),
    });

    await service.update('USR-1', {
      organization: {
        name: 'Updated Org',
        type: OrganizationTypeEnum.VENDOR,
      },
    });

    expect(organizationModel.findByIdAndUpdate).toHaveBeenCalledWith(
      orgId,
      {
        $set: {
          name: 'Updated Org',
          slug: 'updated-org',
        },
      },
      { runValidators: true },
    );
    expect(partyModel.findByIdAndUpdate).not.toHaveBeenCalled();
  });

  it('creates a party and links organizationId on the party when updating a user with organization and no party', async () => {
    const userId = new Types.ObjectId();
    const userDoc = {
      _id: userId,
      id: 'USR-2',
      email: 'newowner@example.com',
      toObject: () => ({
        _id: userId,
        id: 'USR-2',
        email: 'newowner@example.com',
      }),
    };

    userModel.findOne.mockReturnValueOnce({
      exec: jest.fn().mockResolvedValue(userDoc),
    });
    userModel.findByIdAndUpdate.mockReturnValueOnce({
      select: jest.fn().mockReturnValue({
        exec: jest.fn().mockResolvedValue({
          ...userDoc,
          id: 'USR-2',
        }),
      }),
    });

    await service.update('USR-2', {
      organization: {
        name: 'Fresh Org',
        type: OrganizationTypeEnum.VENDOR,
      },
    });

    const createdParty = await partyModel.create.mock.results[0].value;
    const createdOrg = await organizationModel.create.mock.results[0].value;

    expect(organizationModel.create).toHaveBeenCalledWith(
      [
        expect.objectContaining({
          name: 'Fresh Org',
          userId,
        }),
      ],
      undefined,
    );
    expect(
      'partyId' in organizationModel.create.mock.calls[0][0][0],
    ).toBe(false);
    expect(partyModel.findByIdAndUpdate).toHaveBeenCalledWith(
      createdParty[0]._id,
      { $set: { organizationId: createdOrg[0]._id } },
      { runValidators: true },
    );
    expect(userModel.findByIdAndUpdate).toHaveBeenCalledWith(
      userId,
      { $set: { partyId: createdParty[0]._id } },
      { returnDocument: 'after', runValidators: true },
    );
  });

  it('supports partial organization update without name (e.g. status change)', async () => {
    const userId = new Types.ObjectId();
    const partyId = new Types.ObjectId();
    const orgId = new Types.ObjectId();
    const userDoc = {
      _id: userId,
      id: 'USR-1',
      email: 'owner@example.com',
      partyId,
      toObject: () => ({
        _id: userId,
        id: 'USR-1',
        email: 'owner@example.com',
        partyId,
      }),
    };

    userModel.findOne
      .mockReturnValueOnce({ exec: jest.fn().mockResolvedValue(userDoc) })
      .mockReturnValueOnce({
        select: jest.fn().mockReturnValue({
          lean: jest.fn().mockReturnValue({
            exec: jest.fn().mockResolvedValue(userDoc.toObject()),
          }),
        }),
      });
    partyModel.findById.mockReturnValueOnce({
      lean: jest.fn().mockReturnValue({
        exec: jest.fn().mockResolvedValue({
          _id: partyId,
          organizationId: orgId,
        }),
      }),
    });
    organizationModel.findById.mockReturnValueOnce({
      exec: jest.fn().mockResolvedValue({
        _id: orgId,
        name: 'Existing Org',
        slug: 'existing-org',
        code: 'EXISTING_ORG',
        type: OrganizationTypeEnum.VENDOR,
        status: StatusEnum.INACTIVE,
        toObject: () => ({
          _id: orgId,
          name: 'Existing Org',
          slug: 'existing-org',
          code: 'EXISTING_ORG',
          type: OrganizationTypeEnum.VENDOR,
          status: StatusEnum.INACTIVE,
        }),
      }),
    });

    await service.update('USR-1', {
      organization: { status: StatusEnum.ACTIVE },
    });

    expect(organizationModel.findByIdAndUpdate).toHaveBeenCalledWith(
      orgId,
      { $set: { status: StatusEnum.ACTIVE } },
      { runValidators: true },
    );
  });

  it('upserts addresses, contacts, bankAccounts, and documents scoped to the user party', async () => {
    const userId = new Types.ObjectId();
    const partyId = new Types.ObjectId();
    const addressId = new Types.ObjectId();
    const contactId = new Types.ObjectId();
    const bankId = new Types.ObjectId();
    const docId = new Types.ObjectId();
    const userDoc = {
      _id: userId,
      id: 'USR-1',
      email: 'owner@example.com',
      partyId,
      toObject: () => ({
        _id: userId,
        id: 'USR-1',
        email: 'owner@example.com',
        partyId,
      }),
    };

    userModel.findOne
      .mockReturnValueOnce({ exec: jest.fn().mockResolvedValue(userDoc) })
      .mockReturnValueOnce({
        select: jest.fn().mockReturnValue({
          lean: jest.fn().mockReturnValue({
            exec: jest.fn().mockResolvedValue(userDoc.toObject()),
          }),
        }),
      });
    addressModel.findOne.mockReturnValueOnce({
      exec: jest.fn().mockResolvedValue({
        _id: addressId,
        id: 'ADR-1',
        partyId,
        addressType: AddressTypeEnum.REGISTERED,
        addressLine1: 'Old Line',
        city: 'Pune',
        state: 'MH',
        country: 'India',
        postalCode: '411001',
        toObject: () => ({
          _id: addressId,
          id: 'ADR-1',
          partyId,
          addressType: AddressTypeEnum.REGISTERED,
          addressLine1: 'Old Line',
          city: 'Pune',
          state: 'MH',
          country: 'India',
          postalCode: '411001',
        }),
      }),
    });
    contactModel.findOne
      .mockReturnValueOnce({
        exec: jest.fn().mockResolvedValue({
          _id: contactId,
          id: 'CNT-1',
          partyId,
          contactType: ContactTypeEnum.PHONE,
          value: '+919876543210',
          toObject: () => ({
            _id: contactId,
            id: 'CNT-1',
            partyId,
            contactType: ContactTypeEnum.PHONE,
            value: '+919876543210',
          }),
        }),
      })
      .mockReturnValueOnce({ exec: jest.fn().mockResolvedValue(null) })
      .mockReturnValueOnce({
        lean: jest.fn().mockReturnValue({
          exec: jest.fn().mockResolvedValue(null),
        }),
      });
    bankAccountModel.findOne.mockReturnValueOnce({
      exec: jest.fn().mockResolvedValue({
        _id: bankId,
        id: 'BNK-1',
        partyId,
        accountHolderName: 'Old Holder',
        bankName: 'HDFC',
        accountNumberEncrypted: encryptSensitiveValue('111122223333'),
        accountNumberLast4: '3333',
        ifscCode: 'HDFC0001234',
        branchName: 'MG Road',
        accountType: BankAccountTypeEnum.SAVINGS,
        toObject: () => ({
          _id: bankId,
          id: 'BNK-1',
          partyId,
          accountHolderName: 'Old Holder',
          bankName: 'HDFC',
          accountNumberLast4: '3333',
          ifscCode: 'HDFC0001234',
          branchName: 'MG Road',
          accountType: BankAccountTypeEnum.SAVINGS,
        }),
      }),
    });
    docModel.findOne.mockReturnValueOnce({
      exec: jest.fn().mockResolvedValue({
        _id: docId,
        id: 'DOC-1',
        partyId,
        documentType: BusinessDocumentTypeEnum.PAN_CARD,
        documentNumber: 'ABCDE1234F',
        documentUrl: 'https://cdn.example.com/old.pdf',
        toObject: () => ({
          _id: docId,
          id: 'DOC-1',
          partyId,
          documentType: BusinessDocumentTypeEnum.PAN_CARD,
          documentNumber: 'ABCDE1234F',
          documentUrl: 'https://cdn.example.com/old.pdf',
        }),
      }),
    });

    await service.update('USR-1', {
      addresses: [{ id: 'ADR-1', city: 'Mumbai' }],
      contacts: [
        { id: 'CNT-1', value: '+919999999999' },
        { contactType: ContactTypeEnum.EMAIL, value: 'alt@example.com' },
      ],
      bankAccounts: [{ id: 'BNK-1', accountHolderName: 'New Holder' }],
      documents: [
        { id: 'DOC-1', documentUrl: 'https://cdn.example.com/new.pdf' },
      ],
    });

    expect(addressModel.findByIdAndUpdate).toHaveBeenCalledWith(
      addressId,
      { $set: { city: 'Mumbai' } },
      { runValidators: true },
    );
    expect(contactModel.findByIdAndUpdate).toHaveBeenCalledWith(
      contactId,
      { $set: { value: '+919999999999' } },
      { runValidators: true },
    );
    expect(contactModel.create).toHaveBeenCalledWith(
      [
        expect.objectContaining({
          partyId,
          contactType: ContactTypeEnum.EMAIL,
          value: 'alt@example.com',
        }),
      ],
      undefined,
    );
    expect(bankAccountModel.findByIdAndUpdate).toHaveBeenCalledWith(
      bankId,
      { $set: { accountHolderName: 'New Holder' } },
      { runValidators: true },
    );
    expect(docModel.findByIdAndUpdate).toHaveBeenCalledWith(
      docId,
      { $set: { documentUrl: 'https://cdn.example.com/new.pdf' } },
      { runValidators: true },
    );
  });

  it('rejects updating a party child record that does not belong to the user party', async () => {
    const userId = new Types.ObjectId();
    const partyId = new Types.ObjectId();
    const userDoc = {
      _id: userId,
      id: 'USR-1',
      email: 'owner@example.com',
      partyId,
      toObject: () => ({
        _id: userId,
        id: 'USR-1',
        email: 'owner@example.com',
        partyId,
      }),
    };

    userModel.findOne.mockReturnValueOnce({
      exec: jest.fn().mockResolvedValue(userDoc),
    });
    addressModel.findOne.mockReturnValueOnce({
      exec: jest.fn().mockResolvedValue(null),
    });

    await expect(
      service.update('USR-1', {
        addresses: [{ id: 'ADR-OTHER', city: 'Delhi' }],
      }),
    ).rejects.toBeInstanceOf(NotFoundException);

    expect(addressModel.findOne).toHaveBeenCalledWith(
      { id: 'ADR-OTHER', partyId },
      null,
      undefined,
    );
  });

  it('requires name/party/organization when supplying party children on a user without a party', async () => {
    const userId = new Types.ObjectId();
    const userDoc = {
      _id: userId,
      id: 'USR-NO-PARTY',
      email: 'noparty@example.com',
      toObject: () => ({
        _id: userId,
        id: 'USR-NO-PARTY',
        email: 'noparty@example.com',
      }),
    };

    userModel.findOne.mockReturnValueOnce({
      exec: jest.fn().mockResolvedValue(userDoc),
    });

    await expect(
      service.update('USR-NO-PARTY', {
        contacts: [{ contactType: ContactTypeEnum.PHONE, value: '+911234567890' }],
      }),
    ).rejects.toBeInstanceOf(BadRequestException);
  });

  it('updates and removes own party child record via updatePartyChild / removePartyChild', async () => {
    const userId = new Types.ObjectId();
    const partyId = new Types.ObjectId();
    const addressId = new Types.ObjectId();
    const userDoc = {
      _id: userId,
      id: 'USR-1',
      email: 'owner@example.com',
      partyId,
    };

    userModel.findOne.mockReturnValueOnce({
      exec: jest.fn().mockResolvedValue(userDoc),
    });
    addressModel.findOne.mockReturnValueOnce({
      exec: jest.fn().mockResolvedValue({
        _id: addressId,
        id: 'ADR-1',
        partyId,
        city: 'Pune',
        toObject: () => ({ _id: addressId, id: 'ADR-1', partyId, city: 'Pune' }),
      }),
    });

    await service.updatePartyChild(
      'USR-1',
      ProfileResourceEnum.ADDRESSES,
      addressId.toString(),
      { city: 'Jaipur' },
    );

    expect(addressModel.findOne).toHaveBeenCalledWith(
      { _id: addressId, partyId },
      null,
      undefined,
    );
    expect(addressModel.findByIdAndUpdate).toHaveBeenCalledWith(
      addressId,
      { $set: { city: 'Jaipur' } },
      { runValidators: true },
    );

    userModel.findOne.mockReturnValueOnce({
      exec: jest.fn().mockResolvedValue(userDoc),
    });
    addressModel.findOne.mockReturnValueOnce({
      exec: jest.fn().mockResolvedValue({
        _id: addressId,
        id: 'ADR-1',
        partyId,
      }),
    });

    const removed = await service.removePartyChild(
      'USR-1',
      ProfileResourceEnum.ADDRESSES,
      addressId.toString(),
    );

    expect(addressModel.findByIdAndDelete).toHaveBeenCalledWith(
      addressId,
      undefined,
    );
    expect(removed).toEqual({
      deleted: true,
      resource: ProfileResourceEnum.ADDRESSES,
      id: 'ADR-1',
    });
  });

  it('throws NotFoundException in updatePartyChild / removePartyChild when user has no party', async () => {
    userModel.findOne
      .mockReturnValueOnce({
        exec: jest.fn().mockResolvedValue({
          _id: new Types.ObjectId(),
          id: 'USR-EMPTY',
        }),
      })
      .mockReturnValueOnce({
        exec: jest.fn().mockResolvedValue({
          _id: new Types.ObjectId(),
          id: 'USR-EMPTY',
        }),
      });

    await expect(
      service.updatePartyChild(
        'USR-EMPTY',
        ProfileResourceEnum.CONTACTS,
        'CNT-1',
        { value: '+911111111111' },
      ),
    ).rejects.toBeInstanceOf(NotFoundException);

    await expect(
      service.removePartyChild(
        'USR-EMPTY',
        ProfileResourceEnum.CONTACTS,
        'CNT-1',
      ),
    ).rejects.toBeInstanceOf(NotFoundException);
  });

  describe('scope enforcement', () => {
    const makeOrgContext = (orgId: Types.ObjectId): AccessContext => ({
      userId: 'USR-SUB-VENDOR',
      organizationId: orgId.toString(),
      role: {
        id: 'role-sv',
        code: RoleCodeEnum.SUB_VENDOR,
        name: 'Sub Vendor',
      },
      permission: {
        module: ModuleEnum.USERS,
        actions: ['create', 'read', 'update', 'delete'],
        scope: PermissionScopeEnum.ORG,
      },
    });

    it('blocks organization-scoped actor from updating/deleting/viewing/updating-child on a user in another org', async () => {
      const actorOrgId = new Types.ObjectId();
      const otherOrgId = new Types.ObjectId();
      const targetUserId = new Types.ObjectId();
      const targetPartyId = new Types.ObjectId();
      const targetUserDoc = {
        _id: targetUserId,
        id: 'USR-OTHER',
        email: 'other@example.com',
        partyId: targetPartyId,
        toObject: () => ({
          _id: targetUserId,
          id: 'USR-OTHER',
          email: 'other@example.com',
          partyId: targetPartyId,
        }),
      };
      const ctx = makeOrgContext(actorOrgId);

      // update
      userModel.findOne.mockReturnValueOnce({
        exec: jest.fn().mockResolvedValue(targetUserDoc),
      });
      partyModel.findById.mockReturnValueOnce({
        lean: jest.fn().mockReturnValue({
          exec: jest.fn().mockResolvedValue({
            _id: targetPartyId,
            organizationId: otherOrgId,
          }),
        }),
      });
      await expect(
        service.update('USR-OTHER', { name: 'Hacked' }, ctx),
      ).rejects.toBeInstanceOf(ForbiddenException);

      // updatePartyChild
      userModel.findOne.mockReturnValueOnce({
        exec: jest.fn().mockResolvedValue(targetUserDoc),
      });
      partyModel.findById.mockReturnValueOnce({
        lean: jest.fn().mockReturnValue({
          exec: jest.fn().mockResolvedValue({
            _id: targetPartyId,
            organizationId: otherOrgId,
          }),
        }),
      });
      await expect(
        service.updatePartyChild(
          'USR-OTHER',
          ProfileResourceEnum.ADDRESSES,
          'ADR-1',
          { city: 'Delhi' },
          ctx,
        ),
      ).rejects.toBeInstanceOf(ForbiddenException);

      // removePartyChild
      userModel.findOne.mockReturnValueOnce({
        exec: jest.fn().mockResolvedValue(targetUserDoc),
      });
      partyModel.findById.mockReturnValueOnce({
        lean: jest.fn().mockReturnValue({
          exec: jest.fn().mockResolvedValue({
            _id: targetPartyId,
            organizationId: otherOrgId,
          }),
        }),
      });
      await expect(
        service.removePartyChild(
          'USR-OTHER',
          ProfileResourceEnum.ADDRESSES,
          'ADR-1',
          ctx,
        ),
      ).rejects.toBeInstanceOf(ForbiddenException);

      // findByIdSanitized
      userModel.findOne.mockReturnValueOnce({
        select: jest.fn().mockReturnValue({
          lean: jest.fn().mockReturnValue({
            exec: jest.fn().mockResolvedValue(targetUserDoc.toObject()),
          }),
        }),
      });
      partyModel.findById.mockReturnValueOnce({
        lean: jest.fn().mockReturnValue({
          exec: jest.fn().mockResolvedValue({
            _id: targetPartyId,
            organizationId: otherOrgId,
          }),
        }),
      });
      await expect(
        service.findByIdSanitized('USR-OTHER', undefined, ctx),
      ).rejects.toBeInstanceOf(ForbiddenException);

      // remove
      userModel.findOne.mockReturnValueOnce({
        exec: jest.fn().mockResolvedValue(targetUserDoc),
      });
      partyModel.findById.mockReturnValueOnce({
        lean: jest.fn().mockReturnValue({
          exec: jest.fn().mockResolvedValue({
            _id: targetPartyId,
            organizationId: otherOrgId,
          }),
        }),
      });
      await expect(service.remove('USR-OTHER', ctx)).rejects.toBeInstanceOf(
        ForbiddenException,
      );
    });

    it('allows organization-scoped actor to update a user in the same organization, but blocks changing org status', async () => {
      const orgId = new Types.ObjectId();
      const targetUserId = new Types.ObjectId();
      const targetPartyId = new Types.ObjectId();
      const targetUserDoc = {
        _id: targetUserId,
        id: 'USR-SAME-ORG',
        email: 'member@example.com',
        partyId: targetPartyId,
        toObject: () => ({
          _id: targetUserId,
          id: 'USR-SAME-ORG',
          email: 'member@example.com',
          partyId: targetPartyId,
        }),
      };
      const ctx = makeOrgContext(orgId);

      userModel.findOne.mockReturnValueOnce({
        exec: jest.fn().mockResolvedValue(targetUserDoc),
      });
      partyModel.findById.mockReturnValueOnce({
        lean: jest.fn().mockReturnValue({
          exec: jest.fn().mockResolvedValue({
            _id: targetPartyId,
            organizationId: orgId,
          }),
        }),
      });
      await expect(
        service.update(
          'USR-SAME-ORG',
          { organization: { status: StatusEnum.ACTIVE } },
          ctx,
        ),
      ).rejects.toBeInstanceOf(ForbiddenException);

      userModel.findOne
        .mockReturnValueOnce({
          exec: jest.fn().mockResolvedValue(targetUserDoc),
        })
        .mockReturnValueOnce({
          select: jest.fn().mockReturnValue({
            lean: jest.fn().mockReturnValue({
              exec: jest.fn().mockResolvedValue(targetUserDoc.toObject()),
            }),
          }),
        });
      partyModel.findById
        .mockReturnValueOnce({
          lean: jest.fn().mockReturnValue({
            exec: jest.fn().mockResolvedValue({
              _id: targetPartyId,
              organizationId: orgId,
            }),
          }),
        })
        .mockReturnValueOnce({
          exec: jest.fn().mockResolvedValue({
            _id: targetPartyId,
            organizationId: orgId,
            displayName: 'Old Name',
            toObject: () => ({
              _id: targetPartyId,
              organizationId: orgId,
              displayName: 'Old Name',
            }),
          }),
        });

      await service.update('USR-SAME-ORG', { name: 'Updated Member' }, ctx);
      expect(partyModel.findByIdAndUpdate).toHaveBeenCalledWith(
        targetPartyId,
        { $set: { displayName: 'Updated Member' } },
        { runValidators: true },
      );
    });

    it('filters findAll by organizationId for organization-scoped actors', async () => {
      const orgId = new Types.ObjectId();
      await service.findAll({}, makeOrgContext(orgId));

      expect(userModel.aggregate).toHaveBeenCalledWith(
        expect.arrayContaining([
          { $match: { 'party.organizationId': orgId } },
        ]),
      );
    });

    it('links newly created user party to actor organizationId and rejects dto.organization under org scope', async () => {
      const orgId = new Types.ObjectId();
      const ctx = makeOrgContext(orgId);

      await expect(
        service.create(
          {
            email: 'new@example.com',
            password: 'Password@123',
            name: 'New Member',
            organization: {
              name: 'Other Org',
              type: OrganizationTypeEnum.VENDOR,
            },
          },
          undefined,
          ctx,
        ),
      ).rejects.toBeInstanceOf(ForbiddenException);

      await service.create(
        {
          email: 'member@example.com',
          password: 'Password@123',
          name: 'Org Member',
        },
        undefined,
        ctx,
      );

      expect(partyModel.create).toHaveBeenCalledWith(
        [
          expect.objectContaining({
            displayName: 'Org Member',
            organizationId: orgId,
          }),
        ],
        undefined,
      );
    });

    it('restricts own-scoped actor to only their own user record', async () => {
      const ownCtx: AccessContext = {
        userId: 'USR-SELF',
        role: { id: 'r1', code: RoleCodeEnum.AFFILIATE, name: 'Affiliate' },
        permission: {
          module: ModuleEnum.USERS,
          actions: ['read', 'update'],
          scope: PermissionScopeEnum.OWN,
        },
      };
      const otherUserId = new Types.ObjectId();
      userModel.findOne.mockReturnValueOnce({
        exec: jest.fn().mockResolvedValue({
          _id: otherUserId,
          id: 'USR-OTHER',
          email: 'other@example.com',
        }),
      });

      await expect(
        service.update('USR-OTHER', { name: 'Nope' }, ownCtx),
      ).rejects.toBeInstanceOf(ForbiddenException);
    });

    it('allows sub-admin to manage users across organizations regardless of permission scope', async () => {
      const subAdminCtx: AccessContext = {
        userId: 'USR-SUB-ADMIN',
        role: { id: 'r-sa', code: RoleCodeEnum.SUB_ADMIN, name: 'Sub Admin' },
        permission: {
          module: ModuleEnum.USERS,
          actions: ['create', 'read', 'update', 'delete'],
          scope: PermissionScopeEnum.ORG,
        },
      };
      const targetUserId = new Types.ObjectId();
      const targetPartyId = new Types.ObjectId();
      const targetUserDoc = {
        _id: targetUserId,
        id: 'USR-ANY-ORG',
        email: 'any@example.com',
        partyId: targetPartyId,
        toObject: () => ({
          _id: targetUserId,
          id: 'USR-ANY-ORG',
          email: 'any@example.com',
          partyId: targetPartyId,
        }),
      };

      userModel.findOne
        .mockReturnValueOnce({
          exec: jest.fn().mockResolvedValue(targetUserDoc),
        })
        .mockReturnValueOnce({
          select: jest.fn().mockReturnValue({
            lean: jest.fn().mockReturnValue({
              exec: jest.fn().mockResolvedValue(targetUserDoc.toObject()),
            }),
          }),
        });
      partyModel.findById.mockReturnValueOnce({
        exec: jest.fn().mockResolvedValue({
          _id: targetPartyId,
          organizationId: new Types.ObjectId(),
          displayName: 'Old Name',
          toObject: () => ({
            _id: targetPartyId,
            displayName: 'Old Name',
          }),
        }),
      });

      await service.update('USR-ANY-ORG', { name: 'Admin Updated' }, subAdminCtx);
      expect(partyModel.findByIdAndUpdate).toHaveBeenCalledWith(
        targetPartyId,
        { $set: { displayName: 'Admin Updated' } },
        { runValidators: true },
      );
    });

    it('blocks non-super-admin (including sub-admin) from modifying or deleting a super-admin account', async () => {
      const subAdminCtx: AccessContext = {
        userId: 'USR-SUB-ADMIN',
        role: { id: 'r-sub', code: RoleCodeEnum.SUB_ADMIN, name: 'Sub Admin' },
        permission: {
          module: ModuleEnum.USERS,
          actions: ['create', 'read', 'update', 'delete'],
          scope: PermissionScopeEnum.ALL,
        },
      };
      const superAdminRoleId = new Types.ObjectId();
      const targetUserDoc = {
        _id: new Types.ObjectId(),
        id: 'USR-ROOT',
        email: 'root@example.com',
        roleId: [superAdminRoleId],
      };

      userModel.findOne.mockReturnValueOnce({
        exec: jest.fn().mockResolvedValue(targetUserDoc),
      });
      roleModel.findOne.mockReturnValueOnce({
        exec: jest.fn().mockResolvedValue({ _id: superAdminRoleId }),
      });
      await expect(
        service.update('USR-ROOT', { email: 'hijack@example.com' }, subAdminCtx),
      ).rejects.toBeInstanceOf(ForbiddenException);

      userModel.findOne.mockReturnValueOnce({
        exec: jest.fn().mockResolvedValue(targetUserDoc),
      });
      roleModel.findOne.mockReturnValueOnce({
        exec: jest.fn().mockResolvedValue({ _id: superAdminRoleId }),
      });
      await expect(service.remove('USR-ROOT', subAdminCtx)).rejects.toBeInstanceOf(
        ForbiddenException,
      );
    });

    it('blocks sub-vendor from modifying or deleting the organization owner account', async () => {
      const orgId = new Types.ObjectId();
      const vendorOwnerId = new Types.ObjectId();
      const vendorPartyId = new Types.ObjectId();
      const subVendorCtx = makeOrgContext(orgId);
      const ownerDoc = {
        _id: vendorOwnerId,
        id: 'USR-OWNER',
        email: 'owner@example.com',
        partyId: vendorPartyId,
      };

      userModel.findOne.mockReturnValueOnce({
        exec: jest.fn().mockResolvedValue(ownerDoc),
      });
      partyModel.findById.mockReturnValueOnce({
        lean: jest.fn().mockReturnValue({
          exec: jest.fn().mockResolvedValue({
            _id: vendorPartyId,
            organizationId: orgId,
          }),
        }),
      });
      organizationModel.findById.mockReturnValueOnce({
        exec: jest.fn().mockResolvedValue({
          _id: orgId,
          userId: vendorOwnerId,
        }),
      });

      await expect(
        service.update('USR-OWNER', { status: StatusEnum.INACTIVE }, subVendorCtx),
      ).rejects.toBeInstanceOf(ForbiddenException);

      userModel.findOne.mockReturnValueOnce({
        exec: jest.fn().mockResolvedValue(ownerDoc),
      });
      partyModel.findById.mockReturnValueOnce({
        lean: jest.fn().mockReturnValue({
          exec: jest.fn().mockResolvedValue({
            _id: vendorPartyId,
            organizationId: orgId,
          }),
        }),
      });
      organizationModel.findById.mockReturnValueOnce({
        exec: jest.fn().mockResolvedValue({
          _id: orgId,
          userId: vendorOwnerId,
        }),
      });

      await expect(
        service.remove('USR-OWNER', subVendorCtx),
      ).rejects.toBeInstanceOf(ForbiddenException);
    });

    it('blocks assigning a sub-admin role, another org role, or a role exceeding actor permission boundary', async () => {
      const orgId = new Types.ObjectId();
      const orgOwnerId = new Types.ObjectId();
      const otherOwnerId = new Types.ObjectId();
      const staffUserId = new Types.ObjectId();
      const staffPartyId = new Types.ObjectId();
      const actorRoleId = new Types.ObjectId();
      const vendorCtx: AccessContext = {
        userId: 'USR-VENDOR',
        organizationId: orgId.toString(),
        role: {
          id: actorRoleId.toString(),
          code: RoleCodeEnum.VENDOR,
          name: 'Vendor',
        },
        permission: {
          module: ModuleEnum.USERS,
          actions: ['update'],
          scope: PermissionScopeEnum.ORG,
        },
      };
      const staffDoc = {
        _id: staffUserId,
        id: 'USR-STAFF',
        email: 'staff@example.com',
        partyId: staffPartyId,
      };

      const mockStaffInOrg = () => {
        userModel.findOne.mockReturnValueOnce({
          exec: jest.fn().mockResolvedValue(staffDoc),
        });
        partyModel.findById.mockReturnValueOnce({
          lean: jest.fn().mockReturnValue({
            exec: jest.fn().mockResolvedValue({
              _id: staffPartyId,
              organizationId: orgId,
            }),
          }),
        });
        organizationModel.findById.mockReturnValueOnce({
          exec: jest.fn().mockResolvedValue({
            _id: orgId,
            userId: orgOwnerId,
          }),
        });
      };

      // 1. Sub-admin role blocked for non-admin
      mockStaffInOrg();
      roleModel.findOne.mockReturnValueOnce({
        exec: jest.fn().mockResolvedValue({
          _id: new Types.ObjectId(),
          id: 'ROLE-SUBADMIN',
          rolecode: RoleCodeEnum.SUB_ADMIN,
          createdBy: orgOwnerId,
        }),
      });
      await expect(
        service.assignRole('USR-STAFF', { roleId: 'ROLE-SUBADMIN' }, vendorCtx),
      ).rejects.toBeInstanceOf(ForbiddenException);

      // 2. Another organization's role blocked
      mockStaffInOrg();
      organizationModel.findById.mockReturnValueOnce({
        exec: jest.fn().mockResolvedValue({
          _id: orgId,
          userId: orgOwnerId,
        }),
      });
      roleModel.findOne.mockReturnValueOnce({
        exec: jest.fn().mockResolvedValue({
          _id: new Types.ObjectId(),
          id: 'ROLE-OTHER-ORG',
          rolecode: RoleCodeEnum.SUB_VENDOR,
          createdBy: otherOwnerId,
        }),
      });
      await expect(
        service.assignRole('USR-STAFF', { roleId: 'ROLE-OTHER-ORG' }, vendorCtx),
      ).rejects.toBeInstanceOf(ForbiddenException);

      // 3. Role exceeding actor's permission boundary blocked
      mockStaffInOrg();
      organizationModel.findById.mockReturnValueOnce({
        exec: jest.fn().mockResolvedValue({
          _id: orgId,
          userId: orgOwnerId,
        }),
      });
      roleModel.findOne.mockReturnValueOnce({
        exec: jest.fn().mockResolvedValue({
          _id: new Types.ObjectId(),
          id: 'ROLE-TOO-WIDE',
          rolecode: RoleCodeEnum.SUB_VENDOR,
          createdBy: orgOwnerId,
          permissionMatrix: [
            {
              module: ModuleEnum.USERS,
              actions: ['delete'],
              scope: PermissionScopeEnum.ORG,
            },
          ],
        }),
      });
      roleModel.findById.mockReturnValueOnce({
        exec: jest.fn().mockResolvedValue({
          _id: actorRoleId,
          permissionMatrix: [
            {
              module: ModuleEnum.USERS,
              actions: ['read', 'update'],
              scope: PermissionScopeEnum.ORG,
            },
          ],
        }),
      });
      await expect(
        service.assignRole('USR-STAFF', { roleId: 'ROLE-TOO-WIDE' }, vendorCtx),
      ).rejects.toBeInstanceOf(ForbiddenException);
    });

    it('attaches and detaches organization policies only for admin/all scope', async () => {
      const orgId = new Types.ObjectId();
      const policyId = new Types.ObjectId();
      const vendorCtx = makeOrgContext(orgId);
      const superAdminCtx: AccessContext = {
        userId: 'USR-SA',
        role: { id: 'r-sa', code: RoleCodeEnum.SUPER_ADMIN, name: 'Super Admin' },
        permission: {
          module: ModuleEnum.USERS,
          actions: ['update'],
          scope: PermissionScopeEnum.ALL,
        },
      };

      await expect(
        service.attachOrganizationPolicy('USR-1', 'POL-1', vendorCtx),
      ).rejects.toBeInstanceOf(ForbiddenException);
      await expect(
        service.detachOrganizationPolicy('USR-1', 'POL-1', vendorCtx),
      ).rejects.toBeInstanceOf(ForbiddenException);

      const userId = new Types.ObjectId();
      const partyId = new Types.ObjectId();
      userModel.findOne.mockReturnValueOnce({
        exec: jest.fn().mockResolvedValue({ _id: userId, id: 'USR-1', partyId }),
      });
      partyModel.findById.mockReturnValueOnce({
        lean: jest.fn().mockReturnValue({
          exec: jest.fn().mockResolvedValue({ _id: partyId, organizationId: orgId }),
        }),
      });
      policyModel.find.mockReturnValueOnce({
        exec: jest.fn().mockResolvedValue([
          { _id: policyId, id: 'POL-1', status: StatusEnum.ACTIVE, permissions: [] },
        ]),
      });
      organizationModel.findByIdAndUpdate.mockReturnValueOnce({
        exec: jest.fn().mockResolvedValue({ _id: orgId, id: 'ORG-1', policyIds: [policyId] }),
      });

      await service.attachOrganizationPolicy('USR-1', 'POL-1', superAdminCtx);
      expect(organizationModel.findByIdAndUpdate).toHaveBeenCalledWith(
        orgId,
        { $addToSet: { policyIds: policyId } },
        { returnDocument: 'after', runValidators: true },
      );

      userModel.findOne.mockReturnValueOnce({
        exec: jest.fn().mockResolvedValue({ _id: userId, id: 'USR-1', partyId }),
      });
      partyModel.findById.mockReturnValueOnce({
        lean: jest.fn().mockReturnValue({
          exec: jest.fn().mockResolvedValue({ _id: partyId, organizationId: orgId }),
        }),
      });
      organizationModel.findById.mockReturnValueOnce({
        exec: jest.fn().mockResolvedValue({ _id: orgId, id: 'ORG-1', policyIds: [policyId] }),
      });
      policyModel.find.mockReturnValueOnce({
        exec: jest.fn().mockResolvedValue([
          { _id: policyId, id: 'POL-1', status: StatusEnum.ACTIVE, permissions: [] },
        ]),
      });
      organizationModel.findByIdAndUpdate.mockReturnValueOnce({
        exec: jest.fn().mockResolvedValue({ _id: orgId, id: 'ORG-1', policyIds: [] }),
      });

      await service.detachOrganizationPolicy('USR-1', 'POL-1', superAdminCtx);
      expect(organizationModel.findByIdAndUpdate).toHaveBeenLastCalledWith(
        orgId,
        { $pull: { policyIds: policyId } },
        { returnDocument: 'after', runValidators: true },
      );
    });
  });
});
