export interface LocalCacheEntry {
    value: string;
    expiresAt: number;
    sizeBytes: number;
}

export interface CacheStoreStats {
    entries: number;
    maxEntries: number;
    usedBytes: number;
    maxBytes: number;
}