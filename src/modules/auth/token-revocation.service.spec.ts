import { ConfigService } from '@nestjs/config';
import { CacheService } from '../../infrastructure/cache/cache.service';
import { RevokedToken } from './schemas/revoked-token.schema';
import { RevokedTokenKindEnum } from './enums/revoked-token.enum';
import { TokenRevocationService } from './token-revocation.service';

describe('TokenRevocationService', () => {
  const createMocks = (
    ttlConfig: { defaultSeconds: number; maxSeconds: number } = {
      defaultSeconds: 7 * 24 * 60 * 60,
      maxSeconds: 30 * 24 * 60 * 60,
    },
  ) => {
    const cacheMap = new Map<string, unknown>();
    const cacheService = {
      get: jest.fn(async (key: string) => cacheMap.get(key)),
      set: jest.fn(async (key: string, value: unknown) => {
        cacheMap.set(key, value);
      }),
      delete: jest.fn(async (key: string) => {
        cacheMap.delete(key);
      }),
    } as unknown as CacheService;

    const configValues: Record<string, number> = {
      'cache.ttl.defaultSeconds': ttlConfig.defaultSeconds,
      'cache.ttl.maxSeconds': ttlConfig.maxSeconds,
    };
    const configService = {
      getOrThrow: jest.fn((key: string) => configValues[key]),
    } as unknown as ConfigService;

    const updateExec = jest.fn().mockResolvedValue({});
    const findExec = jest.fn().mockResolvedValue([]);
    const model = {
      updateOne: jest.fn(() => ({ exec: updateExec })),
      find: jest.fn(() => ({
        select: jest.fn(() => ({
          lean: jest.fn(() => ({
            exec: findExec,
          })),
        })),
      })),
    };

    const service = new TokenRevocationService(
      model as unknown as ConstructorParameters<typeof TokenRevocationService>[0],
      cacheService,
      configService,
    );

    return {
      service,
      model,
      updateExec,
      findExec,
      cacheService,
      cacheMap,
      configService,
    };
  };

  it('persists hashed token, jti, and sid and caches revocation flags', async () => {
    const { service, model, cacheMap } = createMocks();
    const rawToken = 'header.payload.signature';
    const expectedHash = service.hashToken(rawToken);
    const futureExp = Math.floor(Date.now() / 1000) + 3600;

    await service.revokeToken(rawToken, {
      userId: 'user-1',
      kind: RevokedTokenKindEnum.ACCESS,
      jti: 'jti-1',
      sid: 'sid-1',
      exp: futureExp,
    });

    expect(expectedHash).not.toBe(rawToken);
    expect(expectedHash).toMatch(/^[a-f0-9]{64}$/);
    expect(model.updateOne).toHaveBeenCalledTimes(3);
    expect(model.updateOne).toHaveBeenCalledWith(
      { key: `token:${expectedHash}` },
      expect.objectContaining({
        $setOnInsert: expect.objectContaining({
          key: `token:${expectedHash}`,
          kind: RevokedTokenKindEnum.ACCESS,
          userId: 'user-1',
          jti: 'jti-1',
          sid: 'sid-1',
        }),
      }),
      { upsert: true },
    );
    expect(model.updateOne).toHaveBeenCalledWith(
      { key: 'sid:sid-1' },
      expect.objectContaining({
        $setOnInsert: expect.objectContaining({
          key: 'sid:sid-1',
          kind: RevokedTokenKindEnum.SESSION,
          sid: 'sid-1',
        }),
      }),
      { upsert: true },
    );
    expect(cacheMap.get(`auth:revoked:token:${expectedHash}`)).toBe(true);
    expect(cacheMap.get('auth:revoked:jti:jti-1')).toBe(true);
    expect(cacheMap.get('auth:revoked:sid:sid-1')).toBe(true);
  });

  it('skips session revocation when revokeSession is false', async () => {
    const { service, model, cacheMap } = createMocks();
    const rawToken = 'refresh.token.value';

    await service.revokeToken(rawToken, {
      userId: 'user-1',
      kind: RevokedTokenKindEnum.REFRESH,
      jti: 'jti-refresh-1',
      sid: 'sid-1',
      revokeSession: false,
    });

    expect(model.updateOne).toHaveBeenCalledTimes(2);
    expect(cacheMap.has('auth:revoked:sid:sid-1')).toBe(false);
    expect(cacheMap.get('auth:revoked:jti:jti-refresh-1')).toBe(true);
  });

  it('tolerates duplicate key errors on concurrent revocation', async () => {
    const { service, updateExec } = createMocks();
    updateExec.mockRejectedValueOnce({ code: 11000 });

    await expect(
      service.revokeToken('dup.token.value', { userId: 'user-1' }),
    ).resolves.toBeUndefined();
  });

  it('checks cache first and warms only the matching revoked key from MongoDB', async () => {
    const { service, model, findExec, cacheMap } = createMocks();
    const rawToken = 'rotated.refresh.token';
    const hash = service.hashToken(rawToken);

    // Cache hit path
    cacheMap.set(`auth:revoked:token:${hash}`, true);
    expect(
      await service.isTokenRevoked(rawToken, { jti: 'j-1', sid: 's-1' }),
    ).toBe(true);
    expect(model.find).not.toHaveBeenCalled();

    // Cache miss -> DB hit warms only matched key (must NOT warm sid!)
    cacheMap.clear();
    findExec.mockResolvedValueOnce([{ key: `token:${hash}` }]);
    expect(
      await service.isTokenRevoked(rawToken, { jti: 'j-1', sid: 's-1' }),
    ).toBe(true);
    expect(cacheMap.get(`auth:revoked:token:${hash}`)).toBe(true);
    expect(cacheMap.has('auth:revoked:sid:s-1')).toBe(false);
  });

  it('caches and clears user and session auth cache entries', async () => {
    const { service, cacheMap } = createMocks();

    await service.cacheUserSession('user-1', { id: 'user-1' }, 3600, 'sid-1');
    expect(cacheMap.get('auth:user:user-1')).toEqual({ id: 'user-1' });
    expect(cacheMap.get('auth:session:sid-1')).toEqual({ id: 'user-1' });

    await service.clearUserAuthCache('user-1', 'sid-1');
    expect(cacheMap.has('auth:user:user-1')).toBe(false);
    expect(cacheMap.has('auth:session:sid-1')).toBe(false);
  });

  it('uses configured default and max cache TTL values from ConfigService', async () => {
    const { service, cacheService, findExec } = createMocks({
      defaultSeconds: 120,
      maxSeconds: 600,
    });

    await service.cacheUserSession('user-1', { id: 'user-1' });
    expect(cacheService.set).toHaveBeenCalledWith(
      'auth:user:user-1',
      { id: 'user-1' },
      120,
    );

    await service.cacheUserSession('user-1', { id: 'user-1' }, 5000);
    expect(cacheService.set).toHaveBeenCalledWith(
      'auth:user:user-1',
      { id: 'user-1' },
      600,
    );

    const rawToken = 'revoked.token.value';
    const hash = service.hashToken(rawToken);
    findExec.mockResolvedValueOnce([{ key: `token:${hash}` }]);
    await service.isTokenRevoked(rawToken);
    expect(cacheService.set).toHaveBeenCalledWith(
      `auth:revoked:token:${hash}`,
      true,
      120,
    );
  });
});

// Ensure schema enum export stays referenced cleanly.
export type _RefCheck = RevokedToken;
