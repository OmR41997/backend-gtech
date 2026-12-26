import { Test, TestingModule } from '@nestjs/testing';
import type { Response } from 'express';
import { StatusEnum } from '@common/enums/status.enum';
import type { AuthenticatedRequest } from '@common/interfaces/authenticated.interface';
import { PermissionService } from '@module/roles/permission/permission.service';
import { AuthController } from './auth.controller';
import { AuthService } from './auth.service';
import { ProfileResourceEnum } from './enums/profile-resource.enum';
import { JwtAuthGuard } from './guards/jwt-auth.guard';

describe('AuthController', () => {
  let controller: AuthController;
  let authService: {
    register: jest.Mock;
    login: jest.Mock;
    refresh: jest.Mock;
    logout: jest.Mock;
    getCurrentUser: jest.Mock;
    updateCurrentUser: jest.Mock;
    updateCurrentUserResource: jest.Mock;
    removeCurrentUserResource: jest.Mock;
  };

  beforeEach(async () => {
    authService = {
      register: jest.fn(),
      login: jest.fn(),
      refresh: jest.fn(),
      logout: jest.fn().mockResolvedValue({
        status: 200,
        success: true,
        message: 'Logout successful.',
        data: {
          redirectUrl: '',
          clearCache: true,
          clearStorage: true,
        },
        timestamp: new Date().toISOString(),
      }),
      getCurrentUser: jest.fn(),
      updateCurrentUser: jest.fn(),
      updateCurrentUserResource: jest.fn(),
      removeCurrentUserResource: jest.fn(),
    };

    const module: TestingModule = await Test.createTestingModule({
      controllers: [AuthController],
      providers: [
        { provide: AuthService, useValue: authService },
        {
          provide: PermissionService,
          useValue: { resolveAccess: jest.fn() },
        },
      ],
    })
      .overrideGuard(JwtAuthGuard)
      .useValue({ canActivate: jest.fn().mockReturnValue(true) })
      .compile();

    controller = module.get<AuthController>(AuthController);
  });

  it('should be defined', () => {
    expect(controller).toBeDefined();
  });

  it('clears front-end cache/storage headers and cookies and delegates logout', async () => {
    const request = {
      headers: { authorization: 'Bearer access.jwt.token' },
      user: {
        id: 'usr_123',
        email: 'user@example.com',
        status: StatusEnum.ACTIVE,
        sid: 'sid-1',
      },
    } as unknown as AuthenticatedRequest;

    const response = {
      setHeader: jest.fn(),
      clearCookie: jest.fn(),
    } as unknown as Response;

    const result = await controller.logout(request, response, {
      refreshToken: 'refresh.jwt.token',
      redirectUrl: '',
    });

    expect(authService.logout).toHaveBeenCalledWith({
      accessToken: 'access.jwt.token',
      user: request.user,
      refreshToken: 'refresh.jwt.token',
      redirectUrl: '',
    });
    expect(response.setHeader).toHaveBeenCalledWith(
      'Clear-Site-Data',
      '"cache", "cookies", "storage"',
    );
    expect(response.setHeader).toHaveBeenCalledWith(
      'Cache-Control',
      'no-store, no-cache, must-revalidate, proxy-revalidate',
    );
    expect(response.setHeader).toHaveBeenCalledWith('Pragma', 'no-cache');
    expect(response.setHeader).toHaveBeenCalledWith('Expires', '0');
    expect(response.clearCookie).toHaveBeenCalledWith('accessToken', {
      path: '/',
    });
    expect(response.clearCookie).toHaveBeenCalledWith('refreshToken', {
      path: '/',
    });
    expect(result.data.redirectUrl).toBe('');
  });

  it('supports logout without request body', async () => {
    const request = {
      headers: { authorization: 'Bearer access.jwt.token' },
      user: {
        id: 'usr_123',
        email: 'user@example.com',
        status: StatusEnum.ACTIVE,
      },
    } as unknown as AuthenticatedRequest;
    const response = {
      setHeader: jest.fn(),
      clearCookie: jest.fn(),
    } as unknown as Response;

    await controller.logout(request, response);

    expect(authService.logout).toHaveBeenCalledWith({
      accessToken: 'access.jwt.token',
      user: request.user,
      refreshToken: undefined,
      redirectUrl: undefined,
    });
  });

  it('delegates PATCH /auth/me to authService.updateCurrentUser with active role context', async () => {
    const request = {
      user: {
        id: 'usr_123',
        email: 'user@example.com',
        status: StatusEnum.ACTIVE,
        activeRoleId: '507f1f77bcf86cd799439011',
      },
    } as unknown as AuthenticatedRequest;
    const dto = {
      party: { displayName: 'Updated Display Name' },
      organization: { name: 'Updated Org' },
    };
    const updatedProfile = { id: 'usr_123', party: dto.party };
    authService.updateCurrentUser.mockResolvedValueOnce(updatedProfile);

    const result = await controller.updateMe(request, dto);

    expect(authService.updateCurrentUser).toHaveBeenCalledWith(
      {
        userId: 'usr_123',
        roleId: '507f1f77bcf86cd799439011',
      },
      dto,
    );
    expect(result).toEqual(updatedProfile);
  });

  it('delegates PATCH /auth/me/:resource/:id to authService.updateCurrentUserResource', async () => {
    const request = {
      user: {
        id: 'usr_123',
        email: 'user@example.com',
        status: StatusEnum.ACTIVE,
        activeRoleId: '507f1f77bcf86cd799439011',
      },
    } as unknown as AuthenticatedRequest;
    const body = { city: 'Mumbai' };
    const updatedProfile = { id: 'usr_123' };
    authService.updateCurrentUserResource.mockResolvedValueOnce(updatedProfile);

    const result = await controller.updateMeResource(
      request,
      ProfileResourceEnum.ADDRESSES,
      '507f1f77bcf86cd799439012',
      body,
    );

    expect(authService.updateCurrentUserResource).toHaveBeenCalledWith(
      {
        userId: 'usr_123',
        roleId: '507f1f77bcf86cd799439011',
      },
      ProfileResourceEnum.ADDRESSES,
      '507f1f77bcf86cd799439012',
      body,
    );
    expect(result).toEqual(updatedProfile);
  });

  it('delegates DELETE /auth/me/:resource/:id to authService.removeCurrentUserResource', async () => {
    const request = {
      user: {
        id: 'usr_123',
        email: 'user@example.com',
        status: StatusEnum.ACTIVE,
      },
    } as unknown as AuthenticatedRequest;
    const removed = {
      deleted: true,
      resource: ProfileResourceEnum.CONTACTS,
      id: 'CNT-1',
    };
    authService.removeCurrentUserResource.mockResolvedValueOnce(removed);

    const result = await controller.removeMeResource(
      request,
      ProfileResourceEnum.CONTACTS,
      'CNT-1',
    );

    expect(authService.removeCurrentUserResource).toHaveBeenCalledWith(
      { userId: 'usr_123' },
      ProfileResourceEnum.CONTACTS,
      'CNT-1',
    );
    expect(result).toEqual(removed);
  });
});
