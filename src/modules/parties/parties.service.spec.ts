import { ConflictException, ForbiddenException } from '@nestjs/common';
import { getModelToken } from '@nestjs/mongoose';
import { Test, TestingModule } from '@nestjs/testing';
import { Types } from 'mongoose';
import { ModuleEnum } from '@common/enums/module.enum';
import { PermissionScopeEnum } from '@module/roles/enums/permission-scope.enum';
import { RoleCodeEnum } from '@module/roles/enums/role.enum';
import { User } from '@module/users/schemas/user.schema';
import { PartyTypeEnum } from './enums/party.enum';
import { Address } from './schemas/address.schema';
import { BankAccount } from './schemas/bank-account.schema';
import { Contact } from './schemas/contact.schema';
import { Doc } from './schemas/doc.schema';
import { Party } from './schemas/party.schema';
import { PartiesService } from './parties.service';

describe('PartiesService', () => {
  let service: PartiesService;
  let partyModel: Record<string, any>;
  let addressModel: Record<string, any>;
  let contactModel: Record<string, any>;
  let bankAccountModel: Record<string, any>;
  let docModel: Record<string, any>;

  let userModel: Record<string, any>;

  beforeEach(async () => {
    partyModel = {};
    addressModel = {};
    contactModel = {};
    bankAccountModel = {};
    docModel = {};
    userModel = {};

    const module: TestingModule = await Test.createTestingModule({
      providers: [
        PartiesService,
        { provide: getModelToken(Party.name), useValue: partyModel },
        { provide: getModelToken(Address.name), useValue: addressModel },
        { provide: getModelToken(Contact.name), useValue: contactModel },
        { provide: getModelToken(BankAccount.name), useValue: bankAccountModel },
        { provide: getModelToken(Doc.name), useValue: docModel },
        { provide: getModelToken(User.name), useValue: userModel },
      ],
    }).compile();

    service = module.get<PartiesService>(PartiesService);
  });

  it('should be defined', () => {
    expect(service).toBeDefined();
  });

  it('removes party and child records sequentially with a shared session', async () => {
    const partyObjectId = new Types.ObjectId();
    const callOrder: string[] = [];
    const fakeSession = {
      withTransaction: jest.fn(async (fn: () => Promise<void>) => fn()),
      endSession: jest.fn().mockResolvedValue(undefined),
    };

    partyModel.db = {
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
    partyModel.findOne = jest.fn().mockReturnValue({
      exec: jest.fn().mockResolvedValue({ _id: partyObjectId, id: 'PTY-1' }),
    });
    partyModel.findByIdAndDelete = jest.fn().mockImplementation(() => ({
      exec: jest.fn().mockImplementation(async () => {
        callOrder.push('party');
      }),
    }));
    const makeDeleteMany = (label: string) =>
      jest.fn().mockImplementation(() => ({
        exec: jest.fn().mockImplementation(async () => {
          callOrder.push(label);
        }),
      }));

    addressModel.deleteMany = makeDeleteMany('addresses');
    contactModel.deleteMany = makeDeleteMany('contacts');
    bankAccountModel.deleteMany = makeDeleteMany('bankAccounts');
    docModel.deleteMany = makeDeleteMany('docs');

    const result = await service.remove('PTY-1');

    expect(result).toEqual({ deleted: true, id: 'PTY-1' });
    expect(callOrder).toEqual([
      'addresses',
      'contacts',
      'bankAccounts',
      'docs',
      'party',
    ]);
    expect(addressModel.deleteMany).toHaveBeenCalledWith(
      { partyId: partyObjectId },
      { session: fakeSession },
    );
    expect(contactModel.deleteMany).toHaveBeenCalledWith(
      { partyId: partyObjectId },
      { session: fakeSession },
    );
    expect(bankAccountModel.deleteMany).toHaveBeenCalledWith(
      { partyId: partyObjectId },
      { session: fakeSession },
    );
    expect(docModel.deleteMany).toHaveBeenCalledWith(
      { partyId: partyObjectId },
      { session: fakeSession },
    );
    expect(partyModel.findByIdAndDelete).toHaveBeenCalledWith(partyObjectId, {
      session: fakeSession,
    });
    expect(fakeSession.endSession).toHaveBeenCalledTimes(1);
  });

  it('generates slug from legalName and rejects duplicate (slug, userId)', async () => {
    const ownerUserId = new Types.ObjectId();
    userModel.findOne = jest.fn().mockReturnValue({
      exec: jest.fn().mockResolvedValue({ _id: ownerUserId, id: 'USR-1' }),
    });
    partyModel.findOne = jest.fn().mockReturnValue({
      exec: jest
        .fn()
        .mockResolvedValue({ _id: new Types.ObjectId(), slug: 'acme-pvt-ltd' }),
    });

    await expect(
      service.create(
        {
          partyType: PartyTypeEnum.BUSINESS,
          displayName: 'Acme',
          legalName: 'Acme Pvt. Ltd.',
        },
        'USR-1',
      ),
    ).rejects.toBeInstanceOf(ConflictException);

    expect(partyModel.findOne).toHaveBeenCalledWith(
      { slug: 'acme-pvt-ltd', userId: ownerUserId },
      null,
      undefined,
    );
  });

  it('blocks organization-scoped actor from reading a party in another organization', async () => {
    const actorOrgId = new Types.ObjectId();
    const otherOrgId = new Types.ObjectId();
    partyModel.findOne = jest.fn().mockReturnValue({
      exec: jest.fn().mockResolvedValue({
        _id: new Types.ObjectId(),
        id: 'PTY-OTHER',
        organizationId: otherOrgId,
        userId: new Types.ObjectId(),
      }),
    });

    await expect(
      service.findOne('PTY-OTHER', {
        userId: 'USR-SV',
        organizationId: actorOrgId.toString(),
        role: { id: 'r1', code: RoleCodeEnum.SUB_VENDOR, name: 'Sub Vendor' },
        permission: {
          module: ModuleEnum.PARTIES,
          actions: ['read'],
          scope: PermissionScopeEnum.ORG,
        },
      }),
    ).rejects.toBeInstanceOf(ForbiddenException);
  });
});
