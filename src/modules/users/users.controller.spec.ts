import { BadRequestException } from '@nestjs/common';
import { Test, TestingModule } from '@nestjs/testing';
import { ModuleEnum } from '@common/enums/module.enum';
import type { AuthenticatedRequest } from '@common/interfaces/authenticated.interface';
import { ProfileResourceEnum } from '@module/auth/enums/profile-resource.enum';
import { JwtAuthGuard } from '@module/auth/guards/jwt-auth.guard';
import { PermissionScopeEnum } from '@module/roles/enums/permission-scope.enum';
import { RoleCodeEnum } from '@module/roles/enums/role.enum';
import { PermissionService } from '@module/roles/permission/permission.service';
import { UsersController } from './users.controller';
import { UsersService } from './users.service';

describe('UsersController', () => {
  let controller: UsersController;
  let usersService: {
    updatePartyChild: jest.Mock;
    removePartyChild: jest.Mock;
    getProfile: jest.Mock;
  };

  beforeEach(async () => {
    usersService = {
      updatePartyChild: jest.fn(),
      removePartyChild: jest.fn(),
      getProfile: jest.fn(),
    };

    const module: TestingModule = await Test.createTestingModule({
      controllers: [UsersController],
      providers: [
        { provide: UsersService, useValue: usersService },
        { provide: PermissionService, useValue: { resolveAccess: jest.fn() } },
      ],
    })
      .overrideGuard(JwtAuthGuard)
      .useValue({ canActivate: jest.fn().mockReturnValue(true) })
      .compile();

    controller = module.get<UsersController>(UsersController);
  });

  it('should be defined', () => {
    expect(controller).toBeDefined();
  });

  const accessContext = {
    userId: 'USR-ACTOR',
    organizationId: '507f1f77bcf86cd799439011',
    role: { id: 'r1', code: RoleCodeEnum.SUB_VENDOR, name: 'Sub Vendor' },
    permission: {
      module: ModuleEnum.USERS,
      actions: ['read', 'update'],
      scope: PermissionScopeEnum.ORG,
    },
  };
  const request = { accessContext } as unknown as AuthenticatedRequest;

  it('validates and updates a target user party child resource and returns refreshed profile', async () => {
    const profile = { id: 'USR-1', addresses: [{ city: 'Mumbai' }] };
    usersService.updatePartyChild.mockResolvedValueOnce(undefined);
    usersService.getProfile.mockResolvedValueOnce(profile);

    const result = await controller.updateResource(
      'USR-1',
      ProfileResourceEnum.ADDRESSES,
      'ADR-1',
      { city: '  Mumbai  ' },
      request,
    );

    expect(usersService.updatePartyChild).toHaveBeenCalledWith(
      'USR-1',
      ProfileResourceEnum.ADDRESSES,
      'ADR-1',
      expect.objectContaining({ city: 'Mumbai' }),
      accessContext,
    );
    expect(usersService.getProfile).toHaveBeenCalledWith({ id: 'USR-1' });
    expect(result).toEqual(profile);
  });

  it('rejects disallowed or unknown fields (including id) on PATCH /users/:id/:resource/:resourceId', async () => {
    await expect(
      controller.updateResource(
        'USR-1',
        ProfileResourceEnum.CONTACTS,
        'CNT-1',
        { id: 'CNT-OTHER', value: '+919999999999' },
        request,
      ),
    ).rejects.toBeInstanceOf(BadRequestException);

    expect(usersService.updatePartyChild).not.toHaveBeenCalled();
  });

  it('removes a target user party child resource via UsersService.removePartyChild', async () => {
    const removed = {
      deleted: true,
      resource: ProfileResourceEnum.DOCUMENTS,
      id: 'DOC-1',
    };
    usersService.removePartyChild.mockResolvedValueOnce(removed);

    const result = await controller.removeResource(
      'USR-1',
      ProfileResourceEnum.DOCUMENTS,
      'DOC-1',
      request,
    );

    expect(usersService.removePartyChild).toHaveBeenCalledWith(
      'USR-1',
      ProfileResourceEnum.DOCUMENTS,
      'DOC-1',
      accessContext,
    );
    expect(result).toEqual(removed);
  });
});
