import { Injectable, OnModuleDestroy, OnModuleInit } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import type { CacheStoreStats } from '@common/interfaces/cache.interface';
import { LocalCacheStore } from './local/local-cache.store';
import type { CacheStore } from './cache-store.interface';

@Injectable()
export class CacheService implements OnModuleInit, OnModuleDestroy {
  private readonly store: CacheStore;

  constructor(configService: ConfigService) {
    this.store = new LocalCacheStore(
      configService.getOrThrow<number>('cache.local.maxEntries'),
      configService.getOrThrow<number>('cache.local.maxBytes'),
    );
  }

  onModuleInit(): Promise<void> {
    return this.store.onModuleInit();
  }

  onModuleDestroy(): Promise<void> {
    return this.store.onModuleDestroy();
  }

  async get<T>(key: string): Promise<T | undefined> {
    this.validateKey(key);
    const serialized = await this.store.get(key);
    return serialized === undefined ? undefined : (JSON.parse(serialized) as T);
  }

  async set<T>(key: string, value: T, ttlSeconds: number): Promise<void> {
    this.validateKey(key);
    if (!Number.isSafeInteger(ttlSeconds) || ttlSeconds < 1) {
      throw new RangeError('Cache TTL must be a positive integer in seconds');
    }

    const serialized = JSON.stringify(value);
    if (serialized === undefined) {
      throw new TypeError('Cache values must be JSON serializable');
    }

    await this.store.set(key, serialized, ttlSeconds);
  }

  delete(key: string): Promise<void> {
    this.validateKey(key);
    return this.store.delete(key);
  }

  getStats(): CacheStoreStats {
    return this.store.getStats();
  }

  private validateKey(key: string): void {
    if (key.trim() === '') {
      throw new TypeError('Cache key must not be empty');
    }
  }
}
