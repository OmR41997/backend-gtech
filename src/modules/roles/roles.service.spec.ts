import { ConflictException, ForbiddenException } from '@nestjs/common';
import { getModelToken } from '@nestjs/mongoose';
import { Test, TestingModule } from '@nestjs/testing';
import { Types } from 'mongoose';
import { ModuleEnum } from '@common/enums/module.enum';
import { AccessContext } from '@common/interfaces/authenticated.interface';
import { PermissionScopeEnum } from './enums/permission-scope.enum';
import { Organization } from '@module/organizations/schemas/organization.schema';
import { Party } from '@module/parties/schemas/party.schema';
import { Policy } from '@module/policies/schemas/policy.schema';
import { User } from '@module/users/schemas/user.schema';
import { RoleCodeEnum } from './enums/role.enum';
import { Role } from './schemas/role.schema';
import { RolesService } from './roles.service';

const makeQuery = <T>(value: T) => ({
  exec: jest.fn().mockResolvedValue(value),
});

describe('RolesService', () => {
  let service: RolesService;
  let roleModel: {
    findOne: jest.Mock;
    findById: jest.Mock;
    findByIdAndUpdate: jest.Mock;
    create: jest.Mock;
    db?: { startSession?: jest.Mock };
  };
  let userModel: {
    findOne: jest.Mock;
    findById: jest.Mock;
  };
  let organizationModel: {
    findOne: jest.Mock;
    findById: jest.Mock;
  };
  let partyModel: {
    findById: jest.Mock;
  };
  let policyModel: {
    find: jest.Mock;
  };

  beforeEach(async () => {
    roleModel = {
      findOne: jest.fn().mockReturnValue(makeQuery(null)),
      findById: jest.fn().mockReturnValue(makeQuery(null)),
      findByIdAndUpdate: jest.fn().mockReturnValue(makeQuery(null)),
      create: jest.fn().mockImplementation(async (docs) => docs),
    };
    userModel = {
      findOne: jest.fn().mockReturnValue(makeQuery(null)),
      findById: jest.fn().mockReturnValue(makeQuery(null)),
    };
    organizationModel = {
      findOne: jest.fn().mockReturnValue(makeQuery(null)),
      findById: jest.fn().mockReturnValue(makeQuery(null)),
    };
    partyModel = {
      findById: jest.fn().mockReturnValue(makeQuery(null)),
    };
    policyModel = {
      find: jest.fn().mockReturnValue(makeQuery([])),
    };

    const module: TestingModule = await Test.createTestingModule({
      providers: [
        RolesService,
        { provide: getModelToken(Role.name), useValue: roleModel },
        { provide: getModelToken(User.name), useValue: userModel },
        {
          provide: getModelToken(Organization.name),
          useValue: organizationModel,
        },
        { provide: getModelToken(Party.name), useValue: partyModel },
        { provide: getModelToken(Policy.name), useValue: policyModel },
      ],
    }).compile();

    service = module.get<RolesService>(RolesService);
  });

  it('should be defined', () => {
    expect(service).toBeDefined();
  });

  it('inherits createdBy directly from an owner role without an organization', async () => {
    const ownerId = new Types.ObjectId();
    const ownerRoleId = new Types.ObjectId();

    userModel.findOne.mockReturnValue(
      makeQuery({ _id: ownerId, id: 'USR_1', roleId: [ownerRoleId] }),
    );
    roleModel.findById.mockReturnValue(
      makeQuery({ _id: ownerRoleId, createdBy: ownerId }),
    );

    const created = await service.create(
      {
        roleCode: RoleCodeEnum.SUB_ADMIN,
        name: 'Sub Admin',
        permissionMatrix: [
          {
            module: ModuleEnum.ROLES,
            actions: ['read'],
            scope: PermissionScopeEnum.ALL,
          },
        ],
      },
      'USR_1',
    );

    expect(created).toMatchObject({
      rolecode: RoleCodeEnum.SUB_ADMIN,
      name: 'Sub Admin',
      createdBy: ownerId,
    });
    expect(created.slug).toBeUndefined();
    expect(created.userId).toBeUndefined();
    expect('organizationId' in created).toBe(false);
    expect('parentRoleId' in created).toBe(false);
  });

  it('inherits createdBy from the organization owner even if the assigned role belongs to another user', async () => {
    const vendorOwnerId = new Types.ObjectId();
    const partyId = new Types.ObjectId();
    const orgId = new Types.ObjectId();
    const sharedVendorRoleId = new Types.ObjectId();

    userModel.findOne.mockReturnValue(
      makeQuery({
        _id: vendorOwnerId,
        id: 'USR_VENDOR_2',
        partyId,
        roleId: [sharedVendorRoleId],
      }),
    );
    partyModel.findById.mockReturnValue(
      makeQuery({ _id: partyId, organizationId: orgId }),
    );
    organizationModel.findById.mockReturnValue(
      makeQuery({ _id: orgId, userId: vendorOwnerId }),
    );

    const created = await service.create(
      {
        roleCode: RoleCodeEnum.SUB_VENDOR,
        name: 'Vendor Manager',
      },
      'USR_VENDOR_2',
      {
        userId: 'USR_VENDOR_2',
        organizationId: orgId.toString(),
        role: {
          id: sharedVendorRoleId.toString(),
          code: RoleCodeEnum.VENDOR,
          name: 'Vendor',
        },
        permission: {
          module: ModuleEnum.ROLES,
          actions: ['create'],
          scope: PermissionScopeEnum.ORG,
        },
      },
    );

    expect(created).toMatchObject({
      createdBy: vendorOwnerId,
    });
    expect(created.userId).toBeUndefined();
    expect('organizationId' in created).toBe(false);
    expect('parentRoleId' in created).toBe(false);
  });

  it('inherits createdBy from the organization owner when a staff member creates a role', async () => {
    const ownerId = new Types.ObjectId();
    const staffId = new Types.ObjectId();
    const partyId = new Types.ObjectId();
    const orgId = new Types.ObjectId();
    const leadRoleId = new Types.ObjectId();

    userModel.findOne.mockReturnValue(
      makeQuery({
        _id: staffId,
        id: 'USR_STAFF',
        partyId,
        roleId: [leadRoleId],
      }),
    );
    partyModel.findById.mockReturnValue(
      makeQuery({ _id: partyId, organizationId: orgId }),
    );
    organizationModel.findById.mockReturnValue(
      makeQuery({ _id: orgId, userId: ownerId }),
    );

    const created = await service.create(
      {
        roleCode: RoleCodeEnum.SUB_VENDOR,
        name: 'Store Cashier',
      },
      'USR_STAFF',
      {
        userId: 'USR_STAFF',
        organizationId: orgId.toString(),
        role: {
          id: leadRoleId.toString(),
          code: RoleCodeEnum.SUB_VENDOR,
          name: 'Team Lead',
        },
        permission: {
          module: ModuleEnum.ROLES,
          actions: ['create'],
          scope: PermissionScopeEnum.ORG,
        },
      },
    );

    expect(created).toMatchObject({
      createdBy: ownerId,
    });
    expect(created.userId).toBeUndefined();
    expect('organizationId' in created).toBe(false);
    expect('parentRoleId' in created).toBe(false);
  });

  it('inherits createdBy from the actor role when a staff user without an organization creates a role', async () => {
    const ownerId = new Types.ObjectId();
    const staffId = new Types.ObjectId();
    const staffRoleId = new Types.ObjectId();

    userModel.findOne.mockReturnValue(
      makeQuery({
        _id: staffId,
        id: 'USR_SUB_ADMIN',
        roleId: [staffRoleId],
      }),
    );
    roleModel.findById.mockReturnValue(
      makeQuery({
        _id: staffRoleId,
        createdBy: ownerId,
      }),
    );

    const created = await service.create(
      {
        roleCode: RoleCodeEnum.FRANCHISE,
        name: 'Franchise Lead',
      },
      'USR_SUB_ADMIN',
    );

    expect(created).toMatchObject({
      createdBy: ownerId,
    });
    expect(created.userId).toBeUndefined();
    expect('organizationId' in created).toBe(false);
    expect('parentRoleId' in created).toBe(false);
  });

  it('checks duplicate slug conflicts against the inherited owner userId', async () => {
    const ownerId = new Types.ObjectId();
    const staffId = new Types.ObjectId();
    const partyId = new Types.ObjectId();
    const orgId = new Types.ObjectId();

    userModel.findOne.mockReturnValue(
      makeQuery({
        _id: staffId,
        id: 'USR_STAFF',
        partyId,
      }),
    );
    partyModel.findById.mockReturnValue(
      makeQuery({ _id: partyId, organizationId: orgId }),
    );
    organizationModel.findById.mockReturnValue(
      makeQuery({ _id: orgId, userId: ownerId }),
    );
    roleModel.create.mockRejectedValueOnce({
      code: 11000,
      keyPattern: { slug: 1, createdBy: 1 },
    });

    await expect(
      service.create(
        {
          roleCode: RoleCodeEnum.SUB_VENDOR,
          name: 'Vendor Cashier',
        },
        'USR_STAFF',
      ),
    ).rejects.toBeInstanceOf(ConflictException);

    expect(roleModel.create).toHaveBeenCalledWith(
      [
        expect.objectContaining({
          name: 'Vendor Cashier',
          rolecode: RoleCodeEnum.SUB_VENDOR,
          createdBy: ownerId,
        }),
      ],
      undefined,
    );
  });

  it('allows multiple custom roles under the same roleCode with different names for the same owner', async () => {
    const ownerId = new Types.ObjectId();
    userModel.findOne.mockReturnValue(
      makeQuery({ _id: ownerId, id: 'USR_VENDOR', roleId: [] }),
    );
    roleModel.findOne.mockReturnValue(makeQuery(null));

    const cashier = await service.create(
      { roleCode: RoleCodeEnum.SUB_VENDOR, name: 'Store Cashier' },
      'USR_VENDOR',
    );
    const inventory = await service.create(
      { roleCode: RoleCodeEnum.SUB_VENDOR, name: 'Inventory Manager' },
      'USR_VENDOR',
    );

    expect(cashier).toMatchObject({
      rolecode: RoleCodeEnum.SUB_VENDOR,
      name: 'Store Cashier',
      createdBy: ownerId,
    });
    expect(inventory).toMatchObject({
      rolecode: RoleCodeEnum.SUB_VENDOR,
      name: 'Inventory Manager',
      createdBy: ownerId,
    });
  });

  it('falls back to actorUser._id when no organization or role exists', async () => {
    const actorId = new Types.ObjectId();

    userModel.findOne.mockReturnValue(
      makeQuery({ _id: actorId, id: 'USR_1', roleId: [] }),
    );

    const created = await service.create(
      { roleCode: RoleCodeEnum.AFFILIATE, name: 'Affiliate' },
      'USR_1',
    );

    expect(created).toMatchObject({
      name: 'Affiliate',
      createdBy: actorId,
    });
    expect(created.slug).toBeUndefined();
    expect(created.userId).toBeUndefined();
    expect('organizationId' in created).toBe(false);
    expect('parentRoleId' in created).toBe(false);
  });

  describe('scope and permissions boundary', () => {
    it('blocks non-super-admin from creating or deleting the super-admin role', async () => {
      const subAdminCtx: AccessContext = {
        userId: 'USR_SA',
        role: { id: 'r1', code: RoleCodeEnum.SUB_ADMIN, name: 'Sub Admin' },
        permission: {
          module: ModuleEnum.ROLES,
          actions: ['create', 'read', 'update', 'delete'],
          scope: PermissionScopeEnum.ALL,
        },
      };

      await expect(
        service.create(
          { roleCode: RoleCodeEnum.SUPER_ADMIN, name: 'Super Admin' },
          'USR_SA',
          subAdminCtx,
        ),
      ).rejects.toBeInstanceOf(ForbiddenException);

      roleModel.findOne.mockReturnValueOnce(
        makeQuery({
          _id: new Types.ObjectId(),
          id: 'ROLE_SA',
          rolecode: RoleCodeEnum.SUPER_ADMIN,
        }),
      );
      await expect(
        service.remove('ROLE_SA', subAdminCtx),
      ).rejects.toBeInstanceOf(ForbiddenException);
    });

    it('blocks granting permissions beyond the actor own permission boundary', async () => {
      const actorId = new Types.ObjectId();
      const actorRoleId = new Types.ObjectId();
      const partyId = new Types.ObjectId();
      const orgId = new Types.ObjectId();

      userModel.findOne.mockReturnValue(
        makeQuery({
          _id: actorId,
          id: 'USR_VENDOR',
          partyId,
          roleId: [actorRoleId],
        }),
      );
      roleModel.findById.mockReturnValue(
        makeQuery({
          _id: actorRoleId,
          permissionMatrix: [
            {
              module: ModuleEnum.USERS,
              actions: ['read', 'update'],
              scope: PermissionScopeEnum.ORG,
            },
          ],
        }),
      );

      await expect(
        service.create(
          {
            roleCode: RoleCodeEnum.SUB_VENDOR,
            name: 'Escalated Sub Vendor',
            permissionMatrix: [
              {
                module: ModuleEnum.USERS,
                actions: ['read'],
                scope: PermissionScopeEnum.ALL,
              },
            ],
          },
          'USR_VENDOR',
          {
            userId: 'USR_VENDOR',
            organizationId: orgId.toString(),
            role: {
              id: actorRoleId.toString(),
              code: RoleCodeEnum.VENDOR,
              name: 'Vendor',
            },
            permission: {
              module: ModuleEnum.ROLES,
              actions: ['create'],
              scope: PermissionScopeEnum.ORG,
            },
          },
        ),
      ).rejects.toBeInstanceOf(ForbiddenException);
    });

    it('blocks organization-scoped actor from accessing a role owned by another organization', async () => {
      const orgId = new Types.ObjectId();
      const orgOwnerId = new Types.ObjectId();
      const otherOwnerId = new Types.ObjectId();

      roleModel.findOne.mockReturnValueOnce(
        makeQuery({
          _id: new Types.ObjectId(),
          id: 'ROLE_OTHER',
          rolecode: RoleCodeEnum.SUB_VENDOR,
          createdBy: otherOwnerId,
        }),
      );
      organizationModel.findById.mockReturnValueOnce(
        makeQuery({ _id: orgId, userId: orgOwnerId }),
      );

      await expect(
        service.findOne('ROLE_OTHER', undefined, {
          userId: 'USR_VENDOR',
          organizationId: orgId.toString(),
          role: { id: 'r1', code: RoleCodeEnum.VENDOR, name: 'Vendor' },
          permission: {
            module: ModuleEnum.ROLES,
            actions: ['read'],
            scope: PermissionScopeEnum.ORG,
          },
        }),
      ).rejects.toBeInstanceOf(ForbiddenException);
    });

    it('upserts/removes a single module permission and attaches/detaches a policy on a role', async () => {
      const roleId = new Types.ObjectId();
      const policyId = new Types.ObjectId();

      roleModel.findOne.mockReturnValueOnce(
        makeQuery({
          _id: roleId,
          id: 'ROLE-1',
          rolecode: RoleCodeEnum.SUB_VENDOR,
          permissionMatrix: [
            {
              module: ModuleEnum.PARTIES,
              actions: ['read'],
              scope: PermissionScopeEnum.ORG,
            },
          ],
        }),
      );
      roleModel.findByIdAndUpdate.mockReturnValueOnce(
        makeQuery({ _id: roleId, id: 'ROLE-1' }),
      );

      await service.upsertModulePermission('ROLE-1', ModuleEnum.ROLES, {
        actions: ['read'],
        scope: PermissionScopeEnum.OWN,
      });
      expect(roleModel.findByIdAndUpdate).toHaveBeenCalledWith(
        roleId,
        {
          $set: {
            permissionMatrix: [
              {
                module: ModuleEnum.PARTIES,
                actions: ['read'],
                scope: PermissionScopeEnum.ORG,
              },
              {
                module: ModuleEnum.ROLES,
                actions: ['read'],
                scope: PermissionScopeEnum.OWN,
              },
            ],
          },
        },
        { returnDocument: 'after', runValidators: true },
      );

      roleModel.findOne.mockReturnValueOnce(
        makeQuery({
          _id: roleId,
          id: 'ROLE-1',
          rolecode: RoleCodeEnum.SUB_VENDOR,
          policyIds: [],
        }),
      );
      policyModel.find.mockReturnValueOnce(
        makeQuery([
          {
            _id: policyId,
            id: 'POL-1',
            status: 'active',
            permissions: [],
          },
        ]),
      );
      roleModel.findByIdAndUpdate.mockReturnValueOnce(
        makeQuery({ _id: roleId, id: 'ROLE-1', policyIds: [policyId] }),
      );

      await service.attachPolicy('ROLE-1', 'POL-1');
      expect(roleModel.findByIdAndUpdate).toHaveBeenLastCalledWith(
        roleId,
        { $addToSet: { policyIds: policyId } },
        { returnDocument: 'after', runValidators: true },
      );

      roleModel.findOne.mockReturnValueOnce(
        makeQuery({
          _id: roleId,
          id: 'ROLE-1',
          rolecode: RoleCodeEnum.SUB_VENDOR,
          policyIds: [policyId],
        }),
      );
      policyModel.find.mockReturnValueOnce(
        makeQuery([
          {
            _id: policyId,
            id: 'POL-1',
            status: 'active',
            permissions: [],
          },
        ]),
      );
      roleModel.findByIdAndUpdate.mockReturnValueOnce(
        makeQuery({ _id: roleId, id: 'ROLE-1', policyIds: [] }),
      );

      await service.detachPolicy('ROLE-1', 'POL-1');
      expect(roleModel.findByIdAndUpdate).toHaveBeenLastCalledWith(
        roleId,
        { $pull: { policyIds: policyId } },
        { returnDocument: 'after', runValidators: true },
      );
    });
  });
});
