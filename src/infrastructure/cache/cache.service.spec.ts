import { ConfigService } from '@nestjs/config';
import { jest } from '@jest/globals';
import { CacheService } from './cache.service';

describe('CacheService', () => {
  let service: CacheService;

  beforeEach(() => {
    service = new CacheService(
      new ConfigService({
        cache: { local: { maxEntries: 10_000, maxBytes: 32 * 1024 * 1024 } },
      }),
    );
  });

  afterEach(async () => {
    await service.onModuleDestroy();
    jest.restoreAllMocks();
  });

  it('stores and retrieves JSON values in the local cache', async () => {
    await service.set('invoice:1', { amount: 125 }, 30);

    await expect(service.get('invoice:1')).resolves.toEqual({ amount: 125 });
  });

  it('expires local values after their TTL', async () => {
    const now = jest.spyOn(Date, 'now').mockReturnValue(1_000);
    await service.set('session:1', 'value', 1);

    now.mockReturnValue(2_001);
    await expect(service.get('session:1')).resolves.toBeUndefined();
  });

  it('evicts the least recently used entry when the entry limit is reached', async () => {
    await service.onModuleDestroy();
    service = new CacheService(
      new ConfigService({
        cache: { local: { maxEntries: 2, maxBytes: 1024 } },
      }),
    );
    await service.set('first', 'one', 30);
    await service.set('second', 'two', 30);
    await service.get('first');

    await service.set('third', 'three', 30);

    await expect(service.get('first')).resolves.toBe('one');
    await expect(service.get('second')).resolves.toBeUndefined();
    await expect(service.get('third')).resolves.toBe('three');
  });

  it('evicts entries to stay within the byte limit', async () => {
    await service.onModuleDestroy();
    service = new CacheService(
      new ConfigService({
        cache: { local: { maxEntries: 10, maxBytes: 15 } },
      }),
    );
    await service.set('a', '123456789', 30);

    await service.set('b', '123456789', 30);

    await expect(service.get('a')).resolves.toBeUndefined();
    await expect(service.get('b')).resolves.toBe('123456789');
  });

  it('evicts only the oldest entries needed when the byte limit is crossed', async () => {
    await service.onModuleDestroy();
    service = new CacheService(
      new ConfigService({
        cache: { local: { maxEntries: 10, maxBytes: 18 } },
      }),
    );
    await service.set('k1', '123', 30); // 2 + 5 = 7 bytes
    await service.set('k2', '456', 30); // 2 + 5 = 7 bytes (14 total)

    await service.set('k3', '789', 30); // 2 + 5 = 7 bytes (evicts k1 -> 14 total)

    await expect(service.get('k1')).resolves.toBeUndefined();
    await expect(service.get('k2')).resolves.toBe('456');
    await expect(service.get('k3')).resolves.toBe('789');
    expect(service.getStats().usedBytes).toBe(14);
  });

  it('clamps a local cache byte limit above 512 MB instead of throwing', () => {
    const maxBytes = 512 * 1024 * 1024;
    const cappedService = new CacheService(
      new ConfigService({
        cache: { local: { maxEntries: 10_000, maxBytes: maxBytes + 1 } },
      }),
    );

    expect(cappedService.getStats().maxBytes).toBe(maxBytes);
  });

  it('skips caching entries larger than the byte limit without throwing and clears stale key', async () => {
    await service.onModuleDestroy();
    service = new CacheService(
      new ConfigService({
        cache: { local: { maxEntries: 10, maxBytes: 10 } },
      }),
    );
    await service.set('k', '123', 30);

    await expect(
      service.set('k', 'value-too-large', 30),
    ).resolves.toBeUndefined();
    await expect(service.get('k')).resolves.toBeUndefined();
    expect(service.getStats().usedBytes).toBe(0);
  });

  it('rejects empty keys and invalid TTL values', async () => {
    await expect(service.get(' ')).rejects.toThrow(
      'Cache key must not be empty',
    );
    await expect(service.set('key', 'value', 0)).rejects.toThrow(
      'Cache TTL must be a positive integer in seconds',
    );
  });

  it('reports active cache storage stats and excludes expired entries', async () => {
    const now = jest.spyOn(Date, 'now').mockReturnValue(1_000);
    await service.set('active', 'ok', 60);
    await service.set('expired', 'gone', 1);

    now.mockReturnValue(2_001);
    const stats = service.getStats();

    expect(stats.entries).toBe(1);
    expect(stats.maxEntries).toBe(10_000);
    expect(stats.maxBytes).toBe(32 * 1024 * 1024);
    expect(stats.usedBytes).toBe(
      Buffer.byteLength('active', 'utf8') +
        Buffer.byteLength(JSON.stringify('ok'), 'utf8'),
    );
  });

});
