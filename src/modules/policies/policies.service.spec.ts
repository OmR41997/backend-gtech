import { ForbiddenException } from '@nestjs/common';
import { getModelToken } from '@nestjs/mongoose';
import { Test, TestingModule } from '@nestjs/testing';
import { Types } from 'mongoose';
import { ModuleEnum } from '@common/enums/module.enum';
import { StatusEnum } from '@common/enums/status.enum';
import { AccessContext } from '@common/interfaces/authenticated.interface';
import { Organization } from '@module/organizations/schemas/organization.schema';
import { Party } from '@module/parties/schemas/party.schema';
import { PermissionScopeEnum } from '@module/roles/enums/permission-scope.enum';
import { RoleCodeEnum } from '@module/roles/enums/role.enum';
import { Role } from '@module/roles/schemas/role.schema';
import { User } from '@module/users/schemas/user.schema';
import { PoliciesService } from './policies.service';
import { Policy } from './schemas/policy.schema';

const makeQuery = <T>(value: T) => ({
  exec: jest.fn().mockResolvedValue(value),
});

describe('PoliciesService', () => {
  let service: PoliciesService;
  let policyModel: {
    findOne: jest.Mock;
    findById: jest.Mock;
    find: jest.Mock;
    create: jest.Mock;
    findByIdAndUpdate: jest.Mock;
    findByIdAndDelete: jest.Mock;
  };
  let roleModel: {
    findById: jest.Mock;
    find: jest.Mock;
    updateMany: jest.Mock;
  };
  let organizationModel: {
    findById: jest.Mock;
    findOne: jest.Mock;
    updateMany: jest.Mock;
  };
  let partyModel: { findById: jest.Mock };
  let userModel: { findById: jest.Mock; findOne: jest.Mock };

  beforeEach(async () => {
    policyModel = {
      findOne: jest.fn().mockReturnValue(makeQuery(null)),
      findById: jest.fn().mockReturnValue(makeQuery(null)),
      find: jest.fn().mockReturnValue(makeQuery([])),
      create: jest.fn().mockImplementation(async ([doc]) => [
        { ...doc, _id: new Types.ObjectId() },
      ]),
      findByIdAndUpdate: jest.fn().mockReturnValue(makeQuery(null)),
      findByIdAndDelete: jest.fn().mockReturnValue(makeQuery(null)),
    };
    roleModel = {
      findById: jest.fn().mockReturnValue(makeQuery(null)),
      find: jest.fn().mockReturnValue(makeQuery([])),
      updateMany: jest.fn().mockReturnValue(makeQuery({ modifiedCount: 1 })),
    };
    organizationModel = {
      findById: jest.fn().mockReturnValue(makeQuery(null)),
      findOne: jest.fn().mockReturnValue(makeQuery(null)),
      updateMany: jest.fn().mockReturnValue(makeQuery({ modifiedCount: 1 })),
    };
    partyModel = { findById: jest.fn().mockReturnValue(makeQuery(null)) };
    userModel = {
      findById: jest.fn().mockReturnValue(makeQuery(null)),
      findOne: jest.fn().mockReturnValue(makeQuery(null)),
    };

    const module: TestingModule = await Test.createTestingModule({
      providers: [
        PoliciesService,
        { provide: getModelToken(Policy.name), useValue: policyModel },
        { provide: getModelToken(Role.name), useValue: roleModel },
        {
          provide: getModelToken(Organization.name),
          useValue: organizationModel,
        },
        { provide: getModelToken(Party.name), useValue: partyModel },
        { provide: getModelToken(User.name), useValue: userModel },
      ],
    }).compile();

    service = module.get<PoliciesService>(PoliciesService);
  });

  it('should be defined', () => {
    expect(service).toBeDefined();
  });

  it('creates an RBAC policy inheriting createdBy from the organization owner', async () => {
    const ownerId = new Types.ObjectId();
    const staffId = new Types.ObjectId();
    const orgId = new Types.ObjectId();
    const roleId = new Types.ObjectId();

    userModel.findOne.mockReturnValueOnce(
      makeQuery({ _id: staffId, id: 'USR-1', roleId: [roleId] }),
    );
    roleModel.findById.mockReturnValueOnce(
      makeQuery({
        _id: roleId,
        permissionMatrix: [
          {
            module: ModuleEnum.PARTIES,
            actions: ['read', 'update'],
            scope: PermissionScopeEnum.ORG,
          },
        ],
      }),
    );
    organizationModel.findById.mockReturnValueOnce(
      makeQuery({ _id: orgId, userId: ownerId }),
    );

    const ctx: AccessContext = {
      userId: 'USR-1',
      organizationId: orgId.toString(),
      role: { id: roleId.toString(), code: RoleCodeEnum.VENDOR, name: 'Vendor' },
      permission: {
        module: ModuleEnum.POLICIES,
        actions: ['create'],
        scope: PermissionScopeEnum.ORG,
      },
    };

    const created = await service.create(
      {
        name: 'Catalog Package',
        description: 'Manage party records',
        permissions: [
          {
            module: ModuleEnum.PARTIES,
            actions: ['read'],
            scope: PermissionScopeEnum.ORG,
          },
        ],
      },
      'USR-1',
      ctx,
    );

    expect(created).toMatchObject({
      name: 'Catalog Package',
      createdBy: ownerId,
      status: StatusEnum.INACTIVE,
    });
    expect(created.slug).toBeUndefined();
    expect(created.id).toMatch(/^POL-/);
  });

  it('blocks creating a policy with permissions beyond actor boundary', async () => {
    const actorId = new Types.ObjectId();
    const roleId = new Types.ObjectId();
    const orgId = new Types.ObjectId();

    userModel.findOne.mockReturnValueOnce(
      makeQuery({ _id: actorId, id: 'USR-VENDOR', roleId: [roleId] }),
    );
    roleModel.findById.mockReturnValueOnce(
      makeQuery({
        _id: roleId,
        permissionMatrix: [
          {
            module: ModuleEnum.PARTIES,
            actions: ['read'],
            scope: PermissionScopeEnum.ORG,
          },
        ],
      }),
    );

    const ctx: AccessContext = {
      userId: 'USR-VENDOR',
      organizationId: orgId.toString(),
      role: { id: roleId.toString(), code: RoleCodeEnum.VENDOR, name: 'Vendor' },
      permission: {
        module: ModuleEnum.POLICIES,
        actions: ['create'],
        scope: PermissionScopeEnum.ORG,
      },
    };

    await expect(
      service.create(
        {
          name: 'Escalated Policy',
          permissions: [
            {
              module: ModuleEnum.PARTIES,
              actions: ['delete'],
              scope: PermissionScopeEnum.ALL,
            },
          ],
        },
        'USR-VENDOR',
        ctx,
      ),
    ).rejects.toBeInstanceOf(ForbiddenException);
  });

  it('detaches deleted policy from roles and organizations', async () => {
    const policyId = new Types.ObjectId();
    policyModel.findOne.mockReturnValueOnce(
      makeQuery({ _id: policyId, id: 'POL-1', createdBy: new Types.ObjectId() }),
    );

    const result = await service.remove('POL-1');

    expect(roleModel.updateMany).toHaveBeenCalledWith(
      { policyIds: policyId },
      { $pull: { policyIds: policyId } },
      undefined,
    );
    expect(organizationModel.updateMany).toHaveBeenCalledWith(
      { policyIds: policyId },
      { $pull: { policyIds: policyId } },
      undefined,
    );
    expect(policyModel.findByIdAndDelete).toHaveBeenCalledWith(
      policyId,
      undefined,
    );
    expect(result).toEqual({ deleted: true, id: 'POL-1' });
  });

  it('upserts and removes a single module permission on a policy', async () => {
    const policyId = new Types.ObjectId();
    policyModel.findOne.mockReturnValueOnce(
      makeQuery({
        _id: policyId,
        id: 'POL-1',
        createdBy: new Types.ObjectId(),
        permissions: [
          {
            module: ModuleEnum.PARTIES,
            actions: ['read'],
            scope: PermissionScopeEnum.ORG,
          },
        ],
      }),
    );
    policyModel.findByIdAndUpdate.mockReturnValueOnce(
      makeQuery({ _id: policyId, id: 'POL-1' }),
    );

    await service.upsertModulePermission('POL-1', ModuleEnum.PARTIES, {
      actions: ['read', 'update'],
      scope: PermissionScopeEnum.ORG,
    });

    expect(policyModel.findByIdAndUpdate).toHaveBeenCalledWith(
      policyId,
      {
        $set: {
          permissions: [
            {
              module: ModuleEnum.PARTIES,
              actions: ['read', 'update'],
              scope: PermissionScopeEnum.ORG,
            },
          ],
        },
      },
      { returnDocument: 'after', runValidators: true },
    );

    policyModel.findOne.mockReturnValueOnce(
      makeQuery({
        _id: policyId,
        id: 'POL-1',
        createdBy: new Types.ObjectId(),
        permissions: [
          {
            module: ModuleEnum.PARTIES,
            actions: ['read', 'update'],
            scope: PermissionScopeEnum.ORG,
          },
        ],
      }),
    );
    policyModel.findByIdAndUpdate.mockReturnValueOnce(
      makeQuery({ _id: policyId, id: 'POL-1', permissions: [] }),
    );

    await service.removeModulePermission('POL-1', ModuleEnum.PARTIES);
    expect(policyModel.findByIdAndUpdate).toHaveBeenLastCalledWith(
      policyId,
      { $set: { permissions: [] } },
      { returnDocument: 'after', runValidators: true },
    );
  });
});
