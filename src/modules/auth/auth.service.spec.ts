import {
  BadRequestException,
  NotFoundException,
  UnauthorizedException,
} from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { JwtService } from '@nestjs/jwt';
import { Test, TestingModule } from '@nestjs/testing';
import * as bcrypt from 'bcrypt';
import { randomBytes, scryptSync } from 'node:crypto';
import { StatusEnum } from '@common/enums/status.enum';
import { AuthenticatedUser } from '@common/interfaces/authenticated.interface';
import { hashValue } from '@common/utils/crypto.util';
import { ContactTypeEnum } from '@module/parties/enums/party.enum';
import { PermissionScopeEnum } from '@module/roles/enums/permission-scope.enum';
import { RoleCodeEnum } from '@module/roles/enums/role.enum';
import { Types } from 'mongoose';
import { UsersService } from '@module/users/users.service';
import { CacheService } from '../../infrastructure/cache/cache.service';
import { AuthService } from './auth.service';
import { ProfileResourceEnum } from './enums/profile-resource.enum';
import { RecieveTypeEnum, ResetTypeEnum } from './enums/reset.enum';
import { RevokedTokenKindEnum } from './enums/revoked-token.enum';
import { TokenRevocationService } from './token-revocation.service';

describe('AuthService', () => {
  let service: AuthService;
  let usersService: {
    findById: jest.Mock;
    findPasswordCredentialsById: jest.Mock;
    findByEmail: jest.Mock;
    findByContact: jest.Mock;
    findRoleByCode: jest.Mock;
    findActiveRolesByIds: jest.Mock;
    create: jest.Mock;
    update: jest.Mock;
    updatePartyChild: jest.Mock;
    removePartyChild: jest.Mock;
    hashPassword: jest.Mock;
    updatePasswordHash: jest.Mock;
    updatePassword: jest.Mock;
    getProfile: jest.Mock;
  };
  let jwtService: {
    signAsync: jest.Mock;
    verifyAsync: jest.Mock;
  };
  let tokenRevocationService: {
    revokeToken: jest.Mock;
    isTokenRevoked: jest.Mock;
    cacheUserSession: jest.Mock;
    clearUserAuthCache: jest.Mock;
  };
  let cacheStore: Map<string, unknown>;
  let cacheService: {
    get: jest.Mock;
    set: jest.Mock;
    delete: jest.Mock;
  };

  const authUser: AuthenticatedUser = {
    id: 'usr_123',
    email: 'user@example.com',
    status: StatusEnum.ACTIVE,
    activeRoleCode: 'vendor',
    jti: 'jti-access-1',
    sid: 'sid-1',
    tokenExp: Math.floor(Date.now() / 1000) + 3600,
  };

  beforeEach(async () => {
    usersService = {
      findById: jest.fn(),
      findPasswordCredentialsById: jest.fn(),
      findByEmail: jest.fn(),
      findByContact: jest.fn(),
      findRoleByCode: jest.fn(),
      findActiveRolesByIds: jest.fn(),
      create: jest.fn(),
      update: jest.fn(),
      updatePartyChild: jest.fn(),
      removePartyChild: jest.fn(),
      hashPassword: jest.fn(),
      updatePasswordHash: jest.fn(),
      updatePassword: jest.fn(),
      getProfile: jest.fn(),
    };
    jwtService = {
      signAsync: jest.fn().mockResolvedValue('signed-token'),
      verifyAsync: jest.fn(),
    };
    tokenRevocationService = {
      revokeToken: jest.fn().mockResolvedValue(undefined),
      isTokenRevoked: jest.fn().mockResolvedValue(false),
      cacheUserSession: jest.fn().mockResolvedValue(undefined),
      clearUserAuthCache: jest.fn().mockResolvedValue(undefined),
    };
    cacheStore = new Map<string, unknown>();
    cacheService = {
      get: jest.fn(async (key: string) => cacheStore.get(key)),
      set: jest.fn(async (key: string, value: unknown) => {
        cacheStore.set(key, value);
      }),
      delete: jest.fn(async (key: string) => {
        cacheStore.delete(key);
      }),
    };

    const configService = {
      get: jest.fn((_key: string, defaultValue?: unknown) => defaultValue),
      getOrThrow: jest.fn((key: string) => {
        if (key === 'jwt.accessSecret') return 'test-access-secret';
        if (key === 'jwt.refreshSecret') return 'test-refresh-secret';
        throw new Error(`Unexpected config key: ${key}`);
      }),
    };

    const module: TestingModule = await Test.createTestingModule({
      providers: [
        AuthService,
        { provide: UsersService, useValue: usersService },
        { provide: JwtService, useValue: jwtService },
        { provide: ConfigService, useValue: configService },
        { provide: TokenRevocationService, useValue: tokenRevocationService },
        { provide: CacheService, useValue: cacheService },
      ],
    }).compile();

    service = module.get<AuthService>(AuthService);
  });

  it('should be defined', () => {
    expect(service).toBeDefined();
  });

  it('delegates register with disallowSuperAdmin enabled and returns full sanitized result', async () => {
    const registerPayload = {
      email: 'vendor@example.com',
      password: 'Password@123',
      name: 'Om Rathore',
      role: { roleCode: RoleCodeEnum.VENDOR, name: 'Vendor' },
    };
    const createdResponse = {
      id: 'USR-TEST-1',
      email: 'vendor@example.com',
      status: StatusEnum.INACTIVE,
      role: { id: 'ROLE-1', roleCode: 'vendor', name: 'Vendor' },
      party: { id: 'PTY-1', displayName: 'Om Rathore', legalName: 'Om Rathore' },
    };
    usersService.create.mockResolvedValueOnce(createdResponse);

    const result = await service.register(registerPayload);

    expect(usersService.create).toHaveBeenCalledWith(registerPayload, {
      disallowSuperAdmin: true,
    });
    expect(result).toEqual(createdResponse);
  });

  describe('login', () => {
    it('returns only accessible modules inside user for the requested active role', async () => {
      const userId = new Types.ObjectId();
      const roleId = new Types.ObjectId();
      const passwordHash = await bcrypt.hash('Password@123', 4);

      usersService.findByEmail.mockResolvedValueOnce({
        _id: userId,
        id: 'USER_0001',
        email: 'vendor@example.com',
        password: passwordHash,
        status: StatusEnum.ACTIVE,
        roleId: [roleId],
        partyId: { displayName: 'Vendor User' },
      });
      usersService.findRoleByCode.mockResolvedValueOnce({
        _id: roleId,
        id: 'ROLE_0002',
        rolecode: RoleCodeEnum.VENDOR,
        name: 'Vendor',
        slug: 'vendor',
        status: StatusEnum.ACTIVE,
        permissionMatrix: [
          {
            module: 'Products',
            actions: ['create', 'read', 'read'],
            scope: PermissionScopeEnum.ORG,
          },
          {
            module: 'orders',
            actions: [],
            scope: PermissionScopeEnum.ORG,
          },
          {
            module: '   ',
            actions: ['read'],
            scope: PermissionScopeEnum.OWN,
          },
        ],
      });

      const result = await service.login({
        email: 'vendor@example.com',
        password: 'Password@123',
        roleCode: 'vendor',
      });

      expect(result).not.toHaveProperty('role');
      expect(result).not.toHaveProperty('roles');
      expect(result).not.toHaveProperty('modules');
      expect(result).not.toHaveProperty('permission');
      expect(result.user).toMatchObject({
        id: 'USER_0001',
        name: 'Vendor User',
        email: 'vendor@example.com',
        role: RoleCodeEnum.VENDOR,
        status: StatusEnum.ACTIVE,
        permission: [
          {
            module: 'products',
            actions: ['create', 'read'],
            scope: PermissionScopeEnum.ORG,
          },
        ],
      });
      expect(jwtService.signAsync).toHaveBeenCalledWith(
        expect.objectContaining({
          sub: userId.toString(),
          activeRoleId: roleId.toString(),
          tokenType: 'access',
        }),
        expect.any(Object),
      );
      expect(tokenRevocationService.cacheUserSession).toHaveBeenCalledWith(
        'USER_0001',
        expect.objectContaining({
          role: RoleCodeEnum.VENDOR,
          permission: result.user.permission,
        }),
        undefined,
        expect.any(String),
      );
    });

    it('auto-resolves single active assigned role and puts its accessible modules inside user when roleCode is omitted', async () => {
      const userId = new Types.ObjectId();
      const roleId = new Types.ObjectId();
      const passwordHash = await bcrypt.hash('Password@123', 4);

      usersService.findByEmail.mockResolvedValueOnce({
        _id: userId,
        id: 'USER_0001',
        email: 'admin@example.com',
        password: passwordHash,
        status: StatusEnum.ACTIVE,
        roleId: [roleId],
      });
      usersService.findActiveRolesByIds.mockResolvedValueOnce([
        {
          _id: roleId,
          id: 'ROLE_0001',
          rolecode: RoleCodeEnum.SUPER_ADMIN,
          name: 'Super Admin',
          slug: 'super-admin',
          status: StatusEnum.ACTIVE,
          permissionMatrix: [
            {
              module: 'users',
              actions: ['create', 'read', 'update', 'delete', 'export'],
              scope: PermissionScopeEnum.ALL,
            },
            {
              module: 'roles',
              actions: [],
              scope: PermissionScopeEnum.ALL,
            },
          ],
        },
      ]);

      const result = await service.login({
        email: 'admin@example.com',
        password: 'Password@123',
      });

      expect(usersService.findActiveRolesByIds).toHaveBeenCalledWith([roleId]);
      expect(result).not.toHaveProperty('role');
      expect(result).not.toHaveProperty('roles');
      expect(result).not.toHaveProperty('modules');
      expect(result.user.role).toBe(RoleCodeEnum.SUPER_ADMIN);
      expect(result.user.name).toBe('Super Admin');
      expect(result.user.permission).toEqual([
        {
          module: 'users',
          actions: ['create', 'read', 'update', 'delete', 'export'],
          scope: PermissionScopeEnum.ALL,
        },
      ]);
      expect(jwtService.signAsync).toHaveBeenCalledWith(
        expect.objectContaining({
          sub: userId.toString(),
          activeRoleId: roleId.toString(),
        }),
        expect.any(Object),
      );
    });

    it('merges accessible modules inside user when user has multiple active roles and roleCode is omitted', async () => {
      const userId = new Types.ObjectId();
      const roleId1 = new Types.ObjectId();
      const roleId2 = new Types.ObjectId();
      const passwordHash = await bcrypt.hash('Password@123', 4);

      usersService.findByEmail.mockResolvedValueOnce({
        _id: userId,
        id: 'USER_0003',
        email: 'multi@example.com',
        password: passwordHash,
        status: StatusEnum.ACTIVE,
        roleId: [roleId1, roleId2],
      });
      usersService.findActiveRolesByIds.mockResolvedValueOnce([
        {
          _id: roleId1,
          id: 'ROLE_0002',
          rolecode: RoleCodeEnum.VENDOR,
          name: 'Vendor',
          slug: 'vendor',
          status: StatusEnum.ACTIVE,
          permissionMatrix: [
            {
              module: 'products',
              actions: ['read'],
              scope: PermissionScopeEnum.OWN,
            },
          ],
        },
        {
          _id: roleId2,
          id: 'ROLE_0003',
          rolecode: RoleCodeEnum.SUPPLIER,
          name: 'Supplier',
          slug: 'supplier',
          status: StatusEnum.ACTIVE,
          permissionMatrix: [
            {
              module: 'products',
              actions: ['create', 'update'],
              scope: PermissionScopeEnum.ORG,
            },
            {
              module: 'parties',
              actions: ['read'],
              scope: PermissionScopeEnum.OWN,
            },
            {
              module: 'roles',
              actions: [],
              scope: PermissionScopeEnum.OWN,
            },
          ],
        },
      ]);

      const result = await service.login({
        email: 'multi@example.com',
        password: 'Password@123',
      });

      expect(result).not.toHaveProperty('role');
      expect(result).not.toHaveProperty('roles');
      expect(result).not.toHaveProperty('modules');
      expect(result.user.permission).toEqual([
        {
          module: 'products',
          actions: ['read', 'create', 'update'],
          scope: PermissionScopeEnum.ORG,
        },
        {
          module: 'parties',
          actions: ['read'],
          scope: PermissionScopeEnum.OWN,
        },
      ]);
      expect(jwtService.signAsync.mock.calls[0][0]).not.toHaveProperty(
        'activeRoleId',
      );
    });

    it('returns empty modules inside user when user has no active roles', async () => {
      const userId = new Types.ObjectId();
      const passwordHash = await bcrypt.hash('Password@123', 4);

      usersService.findByEmail.mockResolvedValueOnce({
        _id: userId,
        id: 'USER_0004',
        email: 'norole@example.com',
        password: passwordHash,
        status: StatusEnum.ACTIVE,
        roleId: [],
      });

      const result = await service.login({
        email: 'norole@example.com',
        password: 'Password@123',
      });

      expect(result).not.toHaveProperty('role');
      expect(result).not.toHaveProperty('roles');
      expect(result).not.toHaveProperty('modules');
      expect(result.user.permission).toEqual([]);
    });
  });

  it('revokes access token, clears backend cache, and defaults redirectUrl to empty string', async () => {
    const result = await service.logout({
      accessToken: 'access.jwt.token',
      user: authUser,
    });

    expect(tokenRevocationService.revokeToken).toHaveBeenCalledWith(
      'access.jwt.token',
      {
        userId: authUser.id,
        kind: RevokedTokenKindEnum.ACCESS,
        jti: authUser.jti,
        sid: authUser.sid,
        exp: authUser.tokenExp,
      },
    );
    expect(tokenRevocationService.clearUserAuthCache).toHaveBeenCalledWith(
      authUser.id,
      authUser.sid,
    );
    expect(result).toMatchObject({
      status: 200,
      success: true,
      message: 'Logout successful.',
      data: {
        redirectUrl: '',
        clearCache: true,
        clearStorage: true,
      },
    });
  });

  it('revokes matching refresh token and returns safe redirectUrl', async () => {
    jwtService.verifyAsync.mockResolvedValueOnce({
      sub: authUser.id,
      tokenType: 'refresh',
      jti: 'jti-refresh-1',
      sid: 'sid-1',
      exp: 1999999999,
    });

    const result = await service.logout({
      accessToken: 'access.jwt.token',
      user: authUser,
      refreshToken: 'refresh.jwt.token',
      redirectUrl: '/login',
    });

    expect(jwtService.verifyAsync).toHaveBeenCalledWith(
      'refresh.jwt.token',
      expect.objectContaining({
        secret: 'test-refresh-secret',
        algorithms: ['HS256'],
        ignoreExpiration: true,
      }),
    );
    expect(tokenRevocationService.revokeToken).toHaveBeenCalledWith(
      'refresh.jwt.token',
      {
        userId: authUser.id,
        kind: RevokedTokenKindEnum.REFRESH,
        jti: 'jti-refresh-1',
        sid: 'sid-1',
        exp: 1999999999,
      },
    );
    expect(result.data.redirectUrl).toBe('/login');
  });

  it('rejects logout when refresh token belongs to a different user', async () => {
    jwtService.verifyAsync.mockResolvedValueOnce({
      sub: 'other-user-id',
      tokenType: 'refresh',
      jti: 'jti-other',
      sid: 'sid-other',
    });
    usersService.findById.mockResolvedValueOnce({
      id: 'other-user-id',
      _id: { toString: () => 'other-object-id' },
    });

    await expect(
      service.logout({
        accessToken: 'access.jwt.token',
        user: authUser,
        refreshToken: 'other.refresh.token',
      }),
    ).rejects.toBeInstanceOf(UnauthorizedException);
  });

  it('rejects unsafe redirectUrl schemes', async () => {
    await expect(
      service.logout({
        accessToken: 'access.jwt.token',
        user: authUser,
        redirectUrl: 'javascript:alert(1)',
      }),
    ).rejects.toBeInstanceOf(BadRequestException);
  });

  it('rejects revoked refresh tokens and rotates valid refresh tokens without killing session', async () => {
    jwtService.verifyAsync.mockResolvedValueOnce({
      sub: 'user-obj-1',
      tokenType: 'refresh',
      jti: 'jti-r1',
      sid: 'sid-1',
    });
    tokenRevocationService.isTokenRevoked.mockResolvedValueOnce(true);

    await expect(service.refresh('revoked.refresh.token')).rejects.toBeInstanceOf(
      UnauthorizedException,
    );

    jwtService.verifyAsync.mockResolvedValueOnce({
      sub: 'user-obj-1',
      activeRoleId: 'role-obj-1',
      tokenType: 'refresh',
      jti: 'jti-r2',
      sid: 'sid-2',
      iat: 1999990000,
      exp: 1999999999,
      nbf: 1999990000,
    });
    tokenRevocationService.isTokenRevoked.mockResolvedValueOnce(false);
    usersService.findById.mockResolvedValueOnce({
      id: 'usr_123',
      email: 'user@example.com',
      status: StatusEnum.ACTIVE,
    });

    const pair = await service.refresh('valid.refresh.token');
    expect(jwtService.verifyAsync).toHaveBeenLastCalledWith(
      'valid.refresh.token',
      expect.objectContaining({
        secret: 'test-refresh-secret',
        algorithms: ['HS256'],
      }),
    );
    const [accessPayload] = jwtService.signAsync.mock.calls[0];
    const [refreshPayload] = jwtService.signAsync.mock.calls[1];
    expect(accessPayload).toMatchObject({
      sub: 'user-obj-1',
      activeRoleId: 'role-obj-1',
      tokenType: 'access',
      sid: 'sid-2',
    });
    expect(refreshPayload).toMatchObject({
      sub: 'user-obj-1',
      activeRoleId: 'role-obj-1',
      tokenType: 'refresh',
      sid: 'sid-2',
    });
    for (const signedPayload of [accessPayload, refreshPayload]) {
      expect(signedPayload).not.toHaveProperty('exp');
      expect(signedPayload).not.toHaveProperty('iat');
      expect(signedPayload).not.toHaveProperty('nbf');
      expect(signedPayload.jti).not.toBe('jti-r2');
    }
    expect(pair).toEqual({
      accessToken: 'signed-token',
      refreshToken: 'signed-token',
    });
    expect(tokenRevocationService.revokeToken).toHaveBeenCalledWith(
      'valid.refresh.token',
      expect.objectContaining({
        userId: 'usr_123',
        kind: RevokedTokenKindEnum.REFRESH,
        jti: 'jti-r2',
        sid: 'sid-2',
        revokeSession: false,
      }),
    );
  });

  it('resolves getCurrentUser by custom string id without throwing ObjectId BSONError', async () => {
    usersService.getProfile.mockResolvedValueOnce({ id: 'usr_123' });

    const profile = await service.getCurrentUser({
      userId: 'usr_123',
      roleId: '507f1f77bcf86cd799439011',
    });

    expect(profile).toEqual({ id: 'usr_123' });
    expect(usersService.getProfile).toHaveBeenCalledWith({
      id: 'usr_123',
      roleId: expect.objectContaining({
        toString: expect.any(Function),
      }),
    });
  });

  it('resolves getCurrentUser by Mongo ObjectId when userId is a 24-char hex id', async () => {
    const objectIdHex = '507f1f77bcf86cd799439012';
    usersService.getProfile.mockResolvedValueOnce({ id: 'usr_456' });

    await service.getCurrentUser({ userId: objectIdHex });

    expect(usersService.getProfile).toHaveBeenCalledWith({
      _id: expect.anything(),
    });
  });

  describe('changePassword', () => {
    it('changes password when old password matches and clears auth cache', async () => {
      const hashedOldPassword = await bcrypt.hash('OldPass@123', 4);
      usersService.findPasswordCredentialsById.mockResolvedValueOnce({
        id: 'usr_123',
        status: StatusEnum.ACTIVE,
        password: hashedOldPassword,
      });
      usersService.hashPassword.mockResolvedValueOnce('hashed-new-password');
      usersService.updatePasswordHash.mockResolvedValueOnce(undefined);

      const result = await service.changePassword('usr_123', {
        oldPassword: 'OldPass@123',
        newPassword: 'NewPass@1234',
        confirmPassword: 'NewPass@1234',
      });

      expect(usersService.findPasswordCredentialsById).toHaveBeenCalledWith(
        'usr_123',
      );
      expect(usersService.findById).not.toHaveBeenCalled();
      expect(usersService.hashPassword).toHaveBeenCalledWith('NewPass@1234');
      expect(usersService.updatePasswordHash).toHaveBeenCalledWith(
        'usr_123',
        'hashed-new-password',
      );
      expect(usersService.update).not.toHaveBeenCalled();
      expect(tokenRevocationService.clearUserAuthCache).toHaveBeenCalledWith(
        'usr_123',
      );
      expect(result).toMatchObject({
        status: 200,
        success: true,
        message: 'Password changed successfully.',
        data: { userId: 'usr_123' },
      });
    });

    it('verifies legacy scrypt$ passwords asynchronously during changePassword', async () => {
      const salt = randomBytes(16);
      const derived = scryptSync('OldPass@123', salt, 64);
      const storedHash = `scrypt$${salt.toString('hex')}$${derived.toString('hex')}`;
      usersService.findPasswordCredentialsById.mockResolvedValueOnce({
        id: 'usr_123',
        status: StatusEnum.ACTIVE,
        password: storedHash,
      });
      usersService.hashPassword.mockResolvedValueOnce('hashed-new-password');
      usersService.updatePasswordHash.mockResolvedValueOnce(undefined);

      const result = await service.changePassword('usr_123', {
        oldPassword: 'OldPass@123',
        newPassword: 'NewPass@1234',
        confirmPassword: 'NewPass@1234',
      });

      expect(usersService.updatePasswordHash).toHaveBeenCalledWith(
        'usr_123',
        'hashed-new-password',
      );
      expect(result.success).toBe(true);
    });

    it('rejects mismatched confirmPassword and reused oldPassword', async () => {
      await expect(
        service.changePassword('usr_123', {
          oldPassword: 'OldPass@123',
          newPassword: 'NewPass@1234',
          confirmPassword: 'Different@123',
        }),
      ).rejects.toBeInstanceOf(BadRequestException);

      await expect(
        service.changePassword('usr_123', {
          oldPassword: 'OldPass@123',
          newPassword: 'OldPass@123',
          confirmPassword: 'OldPass@123',
        }),
      ).rejects.toBeInstanceOf(BadRequestException);
    });

    it('rejects incorrect oldPassword without updating password', async () => {
      const hashedOldPassword = await bcrypt.hash('ActualPass@123', 4);
      usersService.findPasswordCredentialsById.mockResolvedValueOnce({
        id: 'usr_123',
        status: StatusEnum.ACTIVE,
        password: hashedOldPassword,
      });
      usersService.hashPassword.mockResolvedValueOnce('hashed-new-password');

      await expect(
        service.changePassword('usr_123', {
          oldPassword: 'WrongPass@123',
          newPassword: 'NewPass@1234',
          confirmPassword: 'NewPass@1234',
        }),
      ).rejects.toBeInstanceOf(UnauthorizedException);
      expect(usersService.updatePasswordHash).not.toHaveBeenCalled();
    });
  });

  describe('resetPassword & resetVerification', () => {
    it('maps email and phone mediums correctly and stores hashed OTP challenge', async () => {
      usersService.findByContact.mockResolvedValueOnce({
        id: 'usr_123',
        status: StatusEnum.ACTIVE,
      });

      const result = await service.resetPassword({
        type: ResetTypeEnum.OTP,
        medium: RecieveTypeEnum.EMAIL,
        identifier: '  USER@Example.COM ',
      });

      expect(usersService.findByContact).toHaveBeenCalledWith(
        ContactTypeEnum.EMAIL,
        'user@example.com',
      );
      expect(cacheService.set).toHaveBeenCalledWith(
        `auth:password-reset:otp:${hashValue('user@example.com')}`,
        expect.objectContaining({
          userId: 'usr_123',
          type: ResetTypeEnum.OTP,
          medium: RecieveTypeEnum.EMAIL,
          identifier: 'user@example.com',
          attempts: 0,
        }),
        600,
      );
      expect(result).toMatchObject({
        status: 200,
        success: true,
        data: {
          type: ResetTypeEnum.OTP,
          medium: RecieveTypeEnum.EMAIL,
          expiresInSeconds: 600,
          resendAfterSeconds: 60,
        },
      });
    });

    it('returns generic success without storing challenge when user is not found', async () => {
      usersService.findByContact.mockRejectedValueOnce(
        new NotFoundException('User not found'),
      );

      const result = await service.resetPassword({
        type: ResetTypeEnum.TOKEN,
        medium: RecieveTypeEnum.PHONE,
        identifier: '+919999999999',
      });

      expect(usersService.findByContact).toHaveBeenCalledWith(
        ContactTypeEnum.PHONE,
        '+919999999999',
      );
      expect(cacheService.set).not.toHaveBeenCalled();
      expect(result.success).toBe(true);
    });

    it('stores hashed reset token and replaces previous active token for user', async () => {
      usersService.findByContact
        .mockResolvedValueOnce({ id: 'usr_123', status: StatusEnum.ACTIVE })
        .mockResolvedValueOnce({ id: 'usr_123', status: StatusEnum.ACTIVE });

      await service.resetPassword({
        type: ResetTypeEnum.TOKEN,
        medium: RecieveTypeEnum.PHONE,
        identifier: '+919999999999',
      });
      const firstActiveHash = cacheStore.get(
        'auth:password-reset:token:active:usr_123',
      ) as string;
      expect(firstActiveHash).toBeDefined();

      await service.resetPassword({
        type: ResetTypeEnum.TOKEN,
        medium: RecieveTypeEnum.PHONE,
        identifier: '+919999999999',
      });
      expect(cacheStore.has(`auth:password-reset:token:${firstActiveHash}`)).toBe(
        false,
      );
    });

    it('verifies OTP in two steps and allows password reset using issued token', async () => {
      const otp = '482913';
      cacheStore.set(
        `auth:password-reset:otp:${hashValue('user@example.com')}`,
        {
          userId: 'usr_123',
          type: ResetTypeEnum.OTP,
          medium: RecieveTypeEnum.EMAIL,
          identifier: 'user@example.com',
          codeHash: hashValue(otp),
          attempts: 0,
          expiresAt: new Date(Date.now() + 60_000).toISOString(),
        },
      );

      const verification = await service.resetVerification({
        type: ResetTypeEnum.OTP,
        value: otp,
        identifier: 'user@example.com',
      });
      expect(verification.data).toMatchObject({
        verified: true,
        resetToken: expect.any(String),
      });
      expect(
        cacheStore.has(`auth:password-reset:otp:${hashValue('user@example.com')}`),
      ).toBe(false);

      const hashedOldPassword = await bcrypt.hash('OldPass@123', 4);
      usersService.findById.mockResolvedValueOnce({
        id: 'usr_123',
        status: StatusEnum.ACTIVE,
        password: hashedOldPassword,
      });
      usersService.update.mockResolvedValueOnce({ id: 'usr_123' });

      const resetResult = await service.resetVerification({
        type: ResetTypeEnum.TOKEN,
        value: (verification.data as { resetToken: string }).resetToken,
        newPassword: 'NewPass@1234',
        confirmPassword: 'NewPass@1234',
      });

      expect(usersService.update).toHaveBeenCalledWith('usr_123', {
        password: 'NewPass@1234',
      });
      expect(tokenRevocationService.clearUserAuthCache).toHaveBeenCalledWith(
        'usr_123',
      );
      expect(resetResult.data).toEqual({
        verified: true,
        passwordReset: true,
      });
    });

    it('increments OTP attempts and locks out after max attempts', async () => {
      const otpKey = `auth:password-reset:otp:${hashValue('user@example.com')}`;
      cacheStore.set(otpKey, {
        userId: 'usr_123',
        type: ResetTypeEnum.OTP,
        medium: RecieveTypeEnum.EMAIL,
        identifier: 'user@example.com',
        codeHash: hashValue('123456'),
        attempts: 4,
        expiresAt: new Date(Date.now() + 60_000).toISOString(),
      });

      await expect(
        service.resetVerification({
          type: ResetTypeEnum.OTP,
          value: '000000',
          identifier: 'user@example.com',
        }),
      ).rejects.toBeInstanceOf(UnauthorizedException);

      expect(cacheStore.has(otpKey)).toBe(false);
    });
  });

  describe('updateCurrentUser', () => {
    it('updates via UsersService.update, clears user auth cache, and returns fresh profile', async () => {
      const roleId = new Types.ObjectId().toString();
      const dto = {
        party: { displayName: 'New Name' },
        organization: { name: 'New Org' },
      };
      const profile = { id: 'usr_123', party: dto.party };

      usersService.update.mockResolvedValueOnce({ id: 'usr_123' });
      usersService.getProfile.mockResolvedValueOnce(profile);

      const result = await service.updateCurrentUser(
        { userId: 'usr_123', roleId },
        dto,
      );

      expect(usersService.update).toHaveBeenCalledWith('usr_123', dto);
      expect(tokenRevocationService.clearUserAuthCache).toHaveBeenCalledWith(
        'usr_123',
      );
      expect(usersService.getProfile).toHaveBeenCalledWith(
        expect.objectContaining({ id: 'usr_123' }),
      );
      expect(result).toEqual(profile);
    });
  });

  describe('updateCurrentUserResource / removeCurrentUserResource', () => {
    it('validates body against the resource DTO, updates via UsersService, clears cache, and returns profile', async () => {
      const itemId = new Types.ObjectId().toString();
      const profile = { id: 'usr_123', addresses: [{ city: 'Mumbai' }] };
      usersService.updatePartyChild.mockResolvedValueOnce(undefined);
      usersService.getProfile.mockResolvedValueOnce(profile);

      const result = await service.updateCurrentUserResource(
        { userId: 'usr_123' },
        ProfileResourceEnum.ADDRESSES,
        itemId,
        { city: '  Mumbai  ' },
      );

      expect(usersService.updatePartyChild).toHaveBeenCalledWith(
        'usr_123',
        ProfileResourceEnum.ADDRESSES,
        itemId,
        expect.objectContaining({ city: 'Mumbai' }),
      );
      expect(tokenRevocationService.clearUserAuthCache).toHaveBeenCalledWith(
        'usr_123',
      );
      expect(result).toEqual(profile);
    });

    it('rejects disallowed or unknown fields (including id) on PATCH /auth/me/:resource/:id', async () => {
      await expect(
        service.updateCurrentUserResource(
          { userId: 'usr_123' },
          ProfileResourceEnum.CONTACTS,
          'CNT-1',
          { id: 'CNT-OTHER', value: '+919999999999' },
        ),
      ).rejects.toBeInstanceOf(BadRequestException);

      expect(usersService.updatePartyChild).not.toHaveBeenCalled();
    });

    it('removes a resource via UsersService.removePartyChild and clears cache', async () => {
      const removed = {
        deleted: true,
        resource: ProfileResourceEnum.BANK_ACCOUNTS,
        id: 'BNK-1',
      };
      usersService.removePartyChild.mockResolvedValueOnce(removed);

      const result = await service.removeCurrentUserResource(
        { userId: 'usr_123' },
        ProfileResourceEnum.BANK_ACCOUNTS,
        'BNK-1',
      );

      expect(usersService.removePartyChild).toHaveBeenCalledWith(
        'usr_123',
        ProfileResourceEnum.BANK_ACCOUNTS,
        'BNK-1',
      );
      expect(tokenRevocationService.clearUserAuthCache).toHaveBeenCalledWith(
        'usr_123',
      );
      expect(result).toEqual(removed);
    });
  });
});
