import { ForbiddenException } from '@nestjs/common';
import { getModelToken } from '@nestjs/mongoose';
import { Test, TestingModule } from '@nestjs/testing';
import { Types } from 'mongoose';
import { ModuleEnum } from '@common/enums/module.enum';
import { Organization } from '../../organizations/schemas/organization.schema';
import { Party } from '../../parties/schemas/party.schema';
import { Policy } from '../../policies/schemas/policy.schema';
import { User } from '../../users/schemas/user.schema';
import { PermissionEffectEnum } from '../enums/permission-effect.enum';
import { PermissionScopeEnum } from '../enums/permission-scope.enum';
import { Role } from '../schemas/role.schema';
import { PermissionService } from './permission.service';

describe('PermissionService', () => {
  let service: PermissionService;
  let userModel: { aggregate: jest.Mock };

  beforeEach(async () => {
    userModel = {
      aggregate: jest.fn().mockResolvedValue([]),
    };

    const module: TestingModule = await Test.createTestingModule({
      providers: [
        PermissionService,
        { provide: getModelToken(User.name), useValue: userModel },
        {
          provide: getModelToken(Role.name),
          useValue: { collection: { name: 'roles' } },
        },
        {
          provide: getModelToken(Party.name),
          useValue: { collection: { name: 'parties' } },
        },
        {
          provide: getModelToken(Organization.name),
          useValue: { collection: { name: 'organizations' } },
        },
        {
          provide: getModelToken(Policy.name),
          useValue: { collection: { name: 'policies' } },
        },
      ],
    }).compile();

    service = module.get<PermissionService>(PermissionService);
  });

  it('should be defined', () => {
    expect(service).toBeDefined();
  });

  it('resolves organizationId from the linked party in getActiveUserRoles', async () => {
    const userId = new Types.ObjectId();
    const orgId = new Types.ObjectId();
    userModel.aggregate.mockResolvedValueOnce([
      {
        organizationId: orgId,
        roles: { _id: new Types.ObjectId(), rolecode: 'vendor', name: 'Vendor' },
      },
    ]);

    const assignments = await service.getActiveUserRoles(userId.toString());

    expect(userModel.aggregate).toHaveBeenCalledWith(
      expect.arrayContaining([
        {
          $lookup: {
            from: 'parties',
            localField: 'partyId',
            foreignField: '_id',
            as: 'party',
          },
        },
        { $unwind: { path: '$party', preserveNullAndEmptyArrays: true } },
        {
          $project: {
            organizationId: '$party.organizationId',
            roles: 1,
            rolePolicies: 1,
            orgPolicies: 1,
            hasOrgPolicies: {
              $gt: [{ $size: { $ifNull: ['$organization.policyIds', []] } }, 0],
            },
          },
        },
      ]),
    );
    expect(assignments[0].organizationId).toBe(orgId.toString());
  });

  it('prefers explicit deny over allow across assigned roles', async () => {
    userModel.aggregate.mockResolvedValueOnce([
      {
        organizationId: new Types.ObjectId(),
        roles: {
          _id: new Types.ObjectId(),
          rolecode: 'vendor',
          name: 'Vendor',
          permissionMatrix: [
            {
              module: ModuleEnum.USERS,
              actions: ['delete'],
              scope: PermissionScopeEnum.ORG,
              effect: PermissionEffectEnum.ALLOW,
            },
          ],
        },
      },
      {
        organizationId: new Types.ObjectId(),
        roles: {
          _id: new Types.ObjectId(),
          rolecode: 'sub-vendor',
          name: 'Restricted Sub Vendor',
          permissionMatrix: [
            {
              module: ModuleEnum.USERS,
              actions: ['delete'],
              scope: PermissionScopeEnum.ORG,
              effect: PermissionEffectEnum.DENY,
            },
          ],
        },
      },
    ]);

    await expect(
      service.resolveAccess({
        userId: new Types.ObjectId().toString(),
        module: ModuleEnum.USERS,
        action: 'delete',
      }),
    ).rejects.toBeInstanceOf(ForbiddenException);
  });

  it('selects the widest allowed scope across multiple active roles', async () => {
    const orgId = new Types.ObjectId();
    userModel.aggregate.mockResolvedValueOnce([
      {
        organizationId: orgId,
        roles: {
          _id: new Types.ObjectId(),
          rolecode: 'affiliate',
          name: 'Affiliate',
          permissionMatrix: [
            {
              module: ModuleEnum.PARTIES,
              actions: ['read'],
              scope: PermissionScopeEnum.OWN,
            },
          ],
        },
      },
      {
        organizationId: orgId,
        roles: {
          _id: new Types.ObjectId(),
          rolecode: 'vendor',
          name: 'Vendor',
          permissionMatrix: [
            {
              module: ModuleEnum.PARTIES,
              actions: ['read'],
              scope: PermissionScopeEnum.ORG,
            },
          ],
        },
      },
    ]);

    const resolved = await service.resolveAccess({
      userId: new Types.ObjectId().toString(),
      module: ModuleEnum.PARTIES,
      action: 'read',
    });

    expect(resolved.permission.scope).toBe(PermissionScopeEnum.ORG);
    expect(resolved.role.code).toBe('vendor');
  });

  it('grants permissions from attached role policies and caps scope to organization boundary', async () => {
    const orgId = new Types.ObjectId();
    jest
      .spyOn(service, 'getActiveUserRoles')
      .mockResolvedValueOnce([
        {
          organizationId: orgId.toString(),
          role: {
            _id: new Types.ObjectId(),
            rolecode: 'vendor',
            name: 'Vendor',
            permissionMatrix: [],
          } as any,
          rolePolicyPermissions: [
            {
              module: ModuleEnum.PARTIES,
              actions: ['read', 'update'],
              scope: PermissionScopeEnum.ALL,
            },
          ],
          organizationBoundary: [
            {
              module: ModuleEnum.PARTIES,
              actions: ['read'],
              scope: PermissionScopeEnum.ORG,
            },
          ],
        },
      ]);

    const readAccess = await service.resolveAccess({
      userId: new Types.ObjectId().toString(),
      module: ModuleEnum.PARTIES,
      action: 'read',
    });
    expect(readAccess.permission.scope).toBe(PermissionScopeEnum.ORG);

    jest
      .spyOn(service, 'getActiveUserRoles')
      .mockResolvedValueOnce([
        {
          organizationId: orgId.toString(),
          role: {
            _id: new Types.ObjectId(),
            rolecode: 'vendor',
            name: 'Vendor',
            permissionMatrix: [],
          } as any,
          rolePolicyPermissions: [
            {
              module: ModuleEnum.PARTIES,
              actions: ['read', 'update'],
              scope: PermissionScopeEnum.ALL,
            },
          ],
          organizationBoundary: [
            {
              module: ModuleEnum.PARTIES,
              actions: ['read'],
              scope: PermissionScopeEnum.ORG,
            },
          ],
        },
      ]);

    await expect(
      service.resolveAccess({
        userId: new Types.ObjectId().toString(),
        module: ModuleEnum.PARTIES,
        action: 'update',
      }),
    ).rejects.toBeInstanceOf(ForbiddenException);
  });
});
