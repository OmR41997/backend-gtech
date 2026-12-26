import { LOCAL_CACHE_MAX_BYTES_LIMIT } from '@common/constants/cache.constant';
import type {
  CacheStoreStats,
  LocalCacheEntry,
} from '@common/interfaces/cache.interface';
import type { CacheStore } from '../cache-store.interface';

export class LocalCacheStore implements CacheStore {
  private readonly entries = new Map<string, LocalCacheEntry>();
  private readonly maxBytes: number;
  private cleanupTimer: NodeJS.Timeout | undefined;
  private storageBytes = 0;

  constructor(
    private readonly maxEntries: number,
    maxBytes: number,
  ) {
    if (!Number.isSafeInteger(maxEntries) || maxEntries < 1) {
      throw new RangeError(
        'Local cache max entries must be a positive integer',
      );
    }
    if (!Number.isSafeInteger(maxBytes) || maxBytes < 1) {
      throw new RangeError('Local cache max bytes must be a positive integer');
    }
    this.maxBytes = Math.min(maxBytes, LOCAL_CACHE_MAX_BYTES_LIMIT);
  }

  async onModuleInit(): Promise<void> {
    this.cleanupTimer = setInterval(() => this.removeExpiredEntries(), 60_000);
    this.cleanupTimer.unref();
  }

  async onModuleDestroy(): Promise<void> {
    if (this.cleanupTimer) {
      clearInterval(this.cleanupTimer);
    }
  }

  async get(key: string): Promise<string | undefined> {
    const entry = this.entries.get(key);
    if (!entry) {
      return undefined;
    }
    if (entry.expiresAt <= Date.now()) {
      this.removeEntry(key);
      return undefined;
    }
    this.entries.delete(key);
    this.entries.set(key, entry);
    return entry.value;
  }

  async set(key: string, value: string, ttlSeconds: number): Promise<void> {
    const sizeBytes =
      Buffer.byteLength(key, 'utf8') + Buffer.byteLength(value, 'utf8');
    if (sizeBytes > this.maxBytes) {
      this.removeEntry(key);
      return;
    }

    this.removeExpiredEntries();
    this.removeEntry(key);
    while (
      this.entries.size >= this.maxEntries ||
      this.storageBytes + sizeBytes > this.maxBytes
    ) {
      const leastRecentlyUsedKey = this.entries.keys().next().value;
      if (leastRecentlyUsedKey === undefined) {
        break;
      }
      this.removeEntry(leastRecentlyUsedKey);
    }

    this.entries.set(key, {
      value,
      expiresAt: Date.now() + ttlSeconds * 1000,
      sizeBytes,
    });
    this.storageBytes += sizeBytes;
  }

  async delete(key: string): Promise<void> {
    this.removeEntry(key);
  }

  getStats(): CacheStoreStats {
    this.removeExpiredEntries();
    return {
      entries: this.entries.size,
      maxEntries: this.maxEntries,
      usedBytes: this.storageBytes,
      maxBytes: this.maxBytes,
    };
  }

  private removeExpiredEntries(): void {
    const now = Date.now();
    for (const [key, entry] of this.entries) {
      if (entry.expiresAt <= now) {
        this.removeEntry(key);
      }
    }
  }

  private removeEntry(key: string): void {
    const entry = this.entries.get(key);
    if (entry) {
      this.entries.delete(key);
      this.storageBytes -= entry.sizeBytes;
    }
  }
}
