import type { CacheStoreStats } from '@common/interfaces/cache.interface';

export interface CacheStore {
  get(key: string): Promise<string | undefined>;
  set(key: string, value: string, ttlSeconds: number): Promise<void>;
  delete(key: string): Promise<void>;
  getStats(): CacheStoreStats;
  onModuleInit(): Promise<void>;
  onModuleDestroy(): Promise<void>;
}
