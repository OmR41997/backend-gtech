import { UnauthorizedException } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import type { Request } from 'express';
import { StatusEnum } from '@common/enums/status.enum';
import { UsersService } from '@module/users/users.service';
import { JwtStrategy } from './jwt.strategy';
import { TokenRevocationService } from '../token-revocation.service';

describe('JwtStrategy', () => {
  const createStrategy = () => {
    const configService = {
      get: jest.fn((_key: string, defaultValue?: unknown) => defaultValue),
      getOrThrow: jest.fn((key: string) => {
        if (key === 'jwt.accessSecret') return 'test-access-secret';
        throw new Error(`Unexpected config key: ${key}`);
      }),
    } as unknown as ConfigService;

    const usersService = {
      findById: jest.fn().mockResolvedValue({
        id: 'usr_123',
        email: 'user@example.com',
        status: StatusEnum.ACTIVE,
        roleId: [],
      }),
      findActiveRoleById: jest.fn(),
      findOrganizationIdByPartyId: jest.fn().mockResolvedValue(undefined),
    } as unknown as UsersService;

    const tokenRevocationService = {
      isTokenRevoked: jest.fn().mockResolvedValue(false),
    } as unknown as TokenRevocationService;

    const strategy = new JwtStrategy(
      configService,
      usersService,
      tokenRevocationService,
    );

    return { strategy, usersService, tokenRevocationService };
  };

  it('rejects revoked access tokens', async () => {
    const { strategy, usersService, tokenRevocationService } = createStrategy();
    (tokenRevocationService.isTokenRevoked as jest.Mock).mockResolvedValueOnce(
      true,
    );

    const request = {
      headers: { authorization: 'Bearer revoked.access.token' },
    } as Request;

    await expect(
      strategy.validate(request, {
        sub: 'user-obj-1',
        tokenType: 'access',
        jti: 'jti-1',
        sid: 'sid-1',
      }),
    ).rejects.toThrow(UnauthorizedException);

    expect(usersService.findById).not.toHaveBeenCalled();
  });

  it('returns jti, sid, and tokenExp for valid non-revoked access tokens', async () => {
    const { strategy, tokenRevocationService } = createStrategy();
    const request = {
      headers: { authorization: 'Bearer valid.access.token' },
    } as Request;

    const user = await strategy.validate(request, {
      sub: 'user-obj-1',
      tokenType: 'access',
      jti: 'jti-1',
      sid: 'sid-1',
      exp: 1999999999,
    });

    expect(tokenRevocationService.isTokenRevoked).toHaveBeenCalledWith(
      'valid.access.token',
      { jti: 'jti-1', sid: 'sid-1' },
    );
    expect(user).toMatchObject({
      id: 'usr_123',
      email: 'user@example.com',
      jti: 'jti-1',
      sid: 'sid-1',
      tokenExp: 1999999999,
    });
  });

  it('resolves organization membership from the user partyId', async () => {
    const { strategy, usersService } = createStrategy();
    (usersService.findById as jest.Mock).mockResolvedValueOnce({
      id: 'usr_123',
      email: 'user@example.com',
      status: StatusEnum.ACTIVE,
      partyId: 'party-obj-1',
      roleId: [],
    });
    (
      usersService.findOrganizationIdByPartyId as jest.Mock
    ).mockResolvedValueOnce('org-obj-1');

    const request = {
      headers: { authorization: 'Bearer valid.access.token' },
    } as Request;

    const user = await strategy.validate(request, {
      sub: 'user-obj-1',
      tokenType: 'access',
      organizationId: 'org-obj-1',
      jti: 'jti-1',
      sid: 'sid-1',
    });

    expect(usersService.findOrganizationIdByPartyId).toHaveBeenCalledWith(
      'party-obj-1',
    );
    expect(user.activeOrganizationId).toBe('org-obj-1');
  });
});
