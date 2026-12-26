import { ForbiddenException } from '@nestjs/common';
import { getModelToken } from '@nestjs/mongoose';
import { Test, TestingModule } from '@nestjs/testing';
import { Types } from 'mongoose';
import { ModuleEnum } from '@common/enums/module.enum';
import { Party } from '@module/parties/schemas/party.schema';
import { PermissionScopeEnum } from '@module/roles/enums/permission-scope.enum';
import { RoleCodeEnum } from '@module/roles/enums/role.enum';
import { User } from '@module/users/schemas/user.schema';
import { OrganizationTypeEnum } from './enums/organization-type.enum';
import { Organization } from './schemas/organization.schema';
import { OrganizationsService } from './organizations.service';

const makeQuery = <T>(value: T) => ({
  exec: jest.fn().mockResolvedValue(value),
});

describe('OrganizationsService', () => {
  let service: OrganizationsService;
  let organizationModel: {
    findOne: jest.Mock;
    create: jest.Mock;
  };
  let userModel: {
    findOne: jest.Mock;
    findById: jest.Mock;
  };
  let partyModel: {
    findByIdAndUpdate: jest.Mock;
  };

  beforeEach(async () => {
    organizationModel = {
      findOne: jest.fn().mockReturnValue(makeQuery(null)),
      create: jest.fn().mockImplementation(async ([doc]) => [
        {
          ...doc,
          _id: new Types.ObjectId(),
        },
      ]),
    };
    userModel = {
      findOne: jest.fn().mockReturnValue(makeQuery(null)),
      findById: jest.fn().mockReturnValue(makeQuery(null)),
    };
    partyModel = {
      findByIdAndUpdate: jest.fn().mockReturnValue(makeQuery(null)),
    };

    const module: TestingModule = await Test.createTestingModule({
      providers: [
        OrganizationsService,
        {
          provide: getModelToken(Organization.name),
          useValue: organizationModel,
        },
        { provide: getModelToken(User.name), useValue: userModel },
        { provide: getModelToken(Party.name), useValue: partyModel },
      ],
    }).compile();

    service = module.get<OrganizationsService>(OrganizationsService);
  });

  it('should be defined', () => {
    expect(service).toBeDefined();
  });

  it('links organizationId on the owner party when creating an organization', async () => {
    const ownerUserId = new Types.ObjectId();
    const ownerPartyId = new Types.ObjectId();
    userModel.findOne.mockReturnValueOnce(
      makeQuery({ _id: ownerUserId, id: 'USR-1', partyId: ownerPartyId }),
    );

    const created = await service.create(
      {
        name: 'Acme Org',
        type: OrganizationTypeEnum.VENDOR,
      },
      'USR-1',
    );

    expect(partyModel.findByIdAndUpdate).toHaveBeenCalledWith(
      ownerPartyId,
      { $set: { organizationId: created._id } },
      { runValidators: true },
    );
  });

  it('does not update a party when the owner user has no partyId', async () => {
    const ownerUserId = new Types.ObjectId();
    userModel.findOne.mockReturnValueOnce(
      makeQuery({ _id: ownerUserId, id: 'USR-2' }),
    );

    await service.create(
      {
        name: 'Solo Org',
        type: OrganizationTypeEnum.VENDOR,
      },
      'USR-2',
    );

    expect(partyModel.findByIdAndUpdate).not.toHaveBeenCalled();
  });

  it('links the target user party instead of the admin party when admin passes userId', async () => {
    const targetUserId = new Types.ObjectId();
    const targetPartyId = new Types.ObjectId();
    userModel.findOne.mockReturnValueOnce(
      makeQuery({ _id: targetUserId, id: 'USR-TARGET', partyId: targetPartyId }),
    );

    const created = await service.create(
      {
        name: 'Client Org',
        type: OrganizationTypeEnum.VENDOR,
        userId: 'USR-TARGET',
      },
      'USR-ADMIN',
      {
        userId: 'USR-ADMIN',
        role: {
          id: 'r-admin',
          code: RoleCodeEnum.SUB_ADMIN,
          name: 'Sub Admin',
        },
        permission: {
          module: ModuleEnum.ORGANIZATIONS,
          actions: ['create'],
          scope: PermissionScopeEnum.ALL,
        },
      },
    );

    expect(userModel.findOne).toHaveBeenCalledWith(
      { id: 'USR-TARGET' },
      null,
      undefined,
    );
    expect(organizationModel.create).toHaveBeenCalledWith(
      [
        expect.objectContaining({
          userId: targetUserId,
          status: 'active',
        }),
      ],
      undefined,
    );
    expect(partyModel.findByIdAndUpdate).toHaveBeenCalledWith(
      targetPartyId,
      { $set: { organizationId: created._id } },
      { runValidators: true },
    );
  });

  it('rejects creating an organization for another user without ALL scope or super-admin role', async () => {
    const targetUserId = new Types.ObjectId();
    userModel.findOne.mockReturnValueOnce(
      makeQuery({ _id: targetUserId, id: 'USR-TARGET' }),
    );

    await expect(
      service.create(
        {
          name: 'Other Org',
          type: OrganizationTypeEnum.VENDOR,
          userId: 'USR-TARGET',
        },
        'USR-OTHER',
        {
          userId: 'USR-OTHER',
          role: {
            id: 'r-vendor',
            code: RoleCodeEnum.VENDOR,
            name: 'Vendor',
          },
          permission: {
            module: ModuleEnum.ORGANIZATIONS,
            actions: ['create'],
            scope: PermissionScopeEnum.OWN,
          },
        },
      ),
    ).rejects.toBeInstanceOf(ForbiddenException);

    expect(organizationModel.create).not.toHaveBeenCalled();
    expect(partyModel.findByIdAndUpdate).not.toHaveBeenCalled();
  });

  it('sets organization status to active when created by super-admin or sub-admin and inactive otherwise', async () => {
    const ownerUserId = new Types.ObjectId();
    userModel.findOne.mockReturnValue(
      makeQuery({ _id: ownerUserId, id: 'USR-1' }),
    );

    const superAdminOrg = await service.create(
      { name: 'SA Org', type: OrganizationTypeEnum.VENDOR },
      'USR-1',
      {
        userId: 'USR-1',
        role: {
          id: 'r-sa',
          code: RoleCodeEnum.SUPER_ADMIN,
          name: 'Super Admin',
        },
        permission: {
          module: ModuleEnum.ORGANIZATIONS,
          actions: ['create'],
          scope: PermissionScopeEnum.ALL,
        },
      },
    );
    const vendorOrg = await service.create(
      { name: 'Vendor Org', type: OrganizationTypeEnum.VENDOR },
      'USR-1',
      {
        userId: 'USR-1',
        role: {
          id: 'r-vendor',
          code: RoleCodeEnum.VENDOR,
          name: 'Vendor',
        },
        permission: {
          module: ModuleEnum.ORGANIZATIONS,
          actions: ['create'],
          scope: PermissionScopeEnum.OWN,
        },
      },
    );

    expect(superAdminOrg.status).toBe('active');
    expect(vendorOrg.status).toBe('inactive');
  });

  it('blocks organization-scoped actor from reading another organization', async () => {
    const actorOrgId = new Types.ObjectId();
    const otherOrgId = new Types.ObjectId();
    organizationModel.findOne.mockReturnValueOnce(
      makeQuery({
        _id: otherOrgId,
        id: 'ORG-OTHER',
        userId: new Types.ObjectId(),
      }),
    );

    await expect(
      service.findOne('ORG-OTHER', undefined, {
        userId: 'USR-SV',
        organizationId: actorOrgId.toString(),
        role: { id: 'r1', code: RoleCodeEnum.SUB_VENDOR, name: 'Sub Vendor' },
        permission: {
          module: ModuleEnum.ORGANIZATIONS,
          actions: ['read'],
          scope: PermissionScopeEnum.ORG,
        },
      }),
    ).rejects.toBeInstanceOf(ForbiddenException);
  });
});
