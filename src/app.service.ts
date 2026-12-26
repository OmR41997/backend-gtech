import { statfs } from 'node:fs/promises';
import { freemem, totalmem } from 'node:os';
import { Injectable, Optional } from '@nestjs/common';
import { InjectConnection } from '@nestjs/mongoose';
import { ConnectionStates, type Connection } from 'mongoose';
import type { HealthResponse } from '@common/interfaces/health.interface';
import type {
  CacheMetrics,
  DatabaseMetrics,
  HealthStatus,
  RequirementCheck,
  RequirementProfile,
  RequirementStatus,
  ServerMetricsResponse,
  UsageSummary,
} from '@common/interfaces/metrics.interface';
import { CacheService } from './infrastructure/cache/cache.service';

const SIZE_UNITS = ['B', 'KB', 'MB', 'GB', 'TB'] as const;
const METRICS_CACHE_TTL_MS = 5_000;
const WARNING_PERCENT = 75;
const CRITICAL_PERCENT = 90;
const RECOMMENDED_FREE_RATIO = (100 - WARNING_PERCENT) / 100;
const MIB = 1024 * 1024;
const GIB = 1024 * MIB;
const MIN_DISK_FOR_FLOOR_BYTES = 4 * GIB;
const MIN_FREE_DISK_WARNING_BYTES = 2 * GIB;
const MIN_FREE_DISK_CRITICAL_BYTES = 512 * MIB;
const MIN_NODE_MAJOR = 20;

const REQUIREMENTS = {
  apiOnly: {
    disk: { minimum: 5 * GIB, recommended: 15 * GIB },
    memory: { minimum: 512 * MIB, recommended: 1 * GIB },
  },
  withLocalDatabase: {
    disk: { minimum: 20 * GIB, recommended: 40 * GIB },
    memory: { minimum: 2 * GIB, recommended: 4 * GIB },
  },
} as const;

interface RawUsage {
  total: number;
  used: number;
  free: number;
  usedPercent: number;
  recommendedFree: number;
}

@Injectable()
export class AppService {
  private visitCount = 0;
  private cachedSnapshot?: {
    data: ServerMetricsResponse;
    expiresAt: number;
  };
  private inFlightRequest?: Promise<ServerMetricsResponse>;

  constructor(
    @Optional() @InjectConnection() private readonly connection?: Connection,
    @Optional() private readonly cacheService?: CacheService,
  ) {}

  getHealth(): HealthResponse {
    this.visitCount += 1;

    return {
      message: 'API is healthy',
      visitCount: this.visitCount,
      version: process.env.npm_package_version ?? '1.0.0',
      timestamp: new Date().toISOString(),
    };
  }

  async getMetrics(): Promise<ServerMetricsResponse> {
    const now = Date.now();
    if (this.cachedSnapshot && this.cachedSnapshot.expiresAt > now) {
      return this.markCached(this.cachedSnapshot.data);
    }

    if (this.inFlightRequest) {
      return this.markCached(await this.inFlightRequest);
    }

    this.inFlightRequest = this.collectMetrics();
    try {
      const snapshot = await this.inFlightRequest;
      this.cachedSnapshot = {
        data: snapshot,
        expiresAt: Date.now() + METRICS_CACHE_TTL_MS,
      };
      return snapshot;
    } finally {
      this.inFlightRequest = undefined;
    }
  }

  private markCached(snapshot: ServerMetricsResponse): ServerMetricsResponse {
    return {
      ...snapshot,
      meta: { ...snapshot.meta, cached: true },
    };
  }

  private async collectMetrics(): Promise<ServerMetricsResponse> {
    const [rawDisk, database] = await Promise.all([
      this.getRawDiskUsage(),
      this.getDatabaseMetrics(),
    ]);
    const rawMemory = this.buildRawUsage(totalmem(), freemem());
    const processMemory = process.memoryUsage();
    const cache = this.getCacheMetrics();
    const { status, warnings } = this.evaluateHealth(
      rawDisk,
      rawMemory,
      database,
      cache,
    );
    const currentNodeMajor = Number(
      process.version.replace(/^v/, '').split('.')[0],
    );
    const nodeOk =
      Number.isFinite(currentNodeMajor) && currentNodeMajor >= MIN_NODE_MAJOR;
    if (!nodeOk) {
      warnings.push(
        `Node.js ${process.version} is below required >= ${MIN_NODE_MAJOR}.`,
      );
    }

    const totalDisk = rawDisk?.total ?? null;
    const disk = rawDisk ? this.formatUsage(rawDisk) : null;

    return {
      status: nodeOk ? status : 'critical',
      ready: nodeOk && status !== 'critical',
      warnings,
      runtime: {
        node: process.version,
        minNode: `>= ${MIN_NODE_MAJOR}`,
        uptimeSeconds: Math.floor(process.uptime()),
      },
      disk,
      memory: {
        ...this.formatUsage(rawMemory),
        processRss: this.formatBytes(processMemory.rss),
        heapUsed: this.formatBytes(processMemory.heapUsed),
        heapTotal: this.formatBytes(processMemory.heapTotal),
      },
      database,
      cache,
      requirements: {
        apiOnly: this.buildRequirementProfile(
          REQUIREMENTS.apiOnly,
          totalDisk,
          rawMemory.total,
        ),
        withLocalDatabase: this.buildRequirementProfile(
          REQUIREMENTS.withLocalDatabase,
          totalDisk,
          rawMemory.total,
        ),
      },
      meta: {
        cached: false,
        cacheTtlMs: METRICS_CACHE_TTL_MS,
        thresholds: {
          warningPercent: WARNING_PERCENT,
          criticalPercent: CRITICAL_PERCENT,
        },
        timestamp: new Date().toISOString(),
      },
    };
  }

  private evaluateHealth(
    disk: RawUsage | null,
    memory: RawUsage,
    database: DatabaseMetrics,
    cache: CacheMetrics | null,
  ): { status: HealthStatus; warnings: string[] } {
    const state: { status: HealthStatus } = { status: 'healthy' };
    const warnings: string[] = [];

    const flag = (next: HealthStatus, message: string) => {
      warnings.push(message);
      if (
        next === 'critical' ||
        (next === 'warning' && state.status === 'healthy')
      ) {
        state.status = next;
      }
    };

    const checkPercent = (label: string, usedPercent: number) => {
      if (usedPercent >= CRITICAL_PERCENT) {
        flag(
          'critical',
          `${label} usage is critical (${usedPercent}% used, critical at ${CRITICAL_PERCENT}%).`,
        );
      } else if (usedPercent >= WARNING_PERCENT) {
        flag(
          'warning',
          `${label} usage is elevated (${usedPercent}% used, warning at ${WARNING_PERCENT}%).`,
        );
      }
    };

    if (!disk) {
      flag('warning', 'Disk metrics are unavailable.');
    } else {
      checkPercent('Disk', disk.usedPercent);
      if (disk.total >= MIN_DISK_FOR_FLOOR_BYTES) {
        if (disk.free < MIN_FREE_DISK_CRITICAL_BYTES) {
          flag(
            'critical',
            `Free disk space is critically low (${this.formatBytes(disk.free)} left, minimum ${this.formatBytes(MIN_FREE_DISK_CRITICAL_BYTES)}).`,
          );
        } else if (disk.free < MIN_FREE_DISK_WARNING_BYTES) {
          flag(
            'warning',
            `Free disk space is below recommended headroom (${this.formatBytes(disk.free)} left, recommended ${this.formatBytes(MIN_FREE_DISK_WARNING_BYTES)}).`,
          );
        }
      }
    }

    checkPercent('System memory', memory.usedPercent);

    if (cache) {
      checkPercent('Local cache', cache.usedPercent);
    }

    if (database.status !== 'connected') {
      flag('warning', 'Database metrics are unavailable.');
    }

    return { status: state.status, warnings };
  }

  private buildRequirementProfile(
    profile: {
      disk: { minimum: number; recommended: number };
      memory: { minimum: number; recommended: number };
    },
    totalDisk: number | null,
    totalMemory: number,
  ): RequirementProfile {
    return {
      disk: this.checkRequirement(
        profile.disk.minimum,
        profile.disk.recommended,
        totalDisk,
      ),
      memory: this.checkRequirement(
        profile.memory.minimum,
        profile.memory.recommended,
        totalMemory,
      ),
    };
  }

  private checkRequirement(
    minimum: number,
    recommended: number,
    actual: number | null,
  ): RequirementCheck {
    let status: RequirementStatus = 'unknown';
    if (actual !== null) {
      if (actual < minimum) {
        status = 'below-minimum';
      } else if (actual < recommended) {
        status = 'below-recommended';
      } else {
        status = 'ok';
      }
    }

    return {
      minimum: this.formatBytes(minimum),
      recommended: this.formatBytes(recommended),
      status,
    };
  }

  private async getRawDiskUsage(): Promise<RawUsage | null> {
    try {
      const stats = await statfs(process.cwd());
      const total = stats.bsize * stats.blocks;
      const free = stats.bsize * stats.bavail;
      const floor =
        total >= MIN_DISK_FOR_FLOOR_BYTES ? MIN_FREE_DISK_WARNING_BYTES : 0;
      return this.buildRawUsage(total, free, floor);
    } catch {
      return null;
    }
  }

  private async getDatabaseMetrics(): Promise<DatabaseMetrics> {
    if (
      !this.connection ||
      this.connection.readyState !== ConnectionStates.connected ||
      !this.connection.db
    ) {
      return { status: 'unavailable' };
    }

    try {
      const stats = await this.connection.db.stats();
      const dataSize = this.toNonNegative(stats.dataSize);
      const storageSize = this.toNonNegative(stats.storageSize);
      const indexSize = this.toNonNegative(stats.indexSize);
      const totalSize =
        typeof stats.totalSize === 'number' && Number.isFinite(stats.totalSize)
          ? Math.max(0, stats.totalSize)
          : storageSize + indexSize;

      return {
        status: 'connected',
        collections: this.toNonNegative(stats.collections),
        documents: this.toNonNegative(stats.objects),
        dataSize: this.formatBytes(dataSize),
        storageSize: this.formatBytes(storageSize),
        indexSize: this.formatBytes(indexSize),
        totalSize: this.formatBytes(totalSize),
      };
    } catch {
      return { status: 'unavailable' };
    }
  }

  private getCacheMetrics(): CacheMetrics | null {
    if (!this.cacheService) {
      return null;
    }

    const stats = this.cacheService.getStats();
    return {
      entries: `${stats.entries} / ${stats.maxEntries}`,
      used: this.formatBytes(stats.usedBytes),
      max: this.formatBytes(stats.maxBytes),
      usedPercent: this.calculatePercent(stats.usedBytes, stats.maxBytes),
    };
  }

  private buildRawUsage(
    totalBytes: number,
    freeBytes: number,
    minRecommendedFreeBytes = 0,
  ): RawUsage {
    const total = this.toNonNegative(totalBytes);
    const free = Math.min(total, this.toNonNegative(freeBytes));
    const used = Math.max(0, total - free);

    return {
      total,
      used,
      free,
      usedPercent: this.calculatePercent(used, total),
      recommendedFree: Math.max(
        Math.round(total * RECOMMENDED_FREE_RATIO),
        minRecommendedFreeBytes,
      ),
    };
  }

  private formatUsage(usage: RawUsage): UsageSummary {
    return {
      total: this.formatBytes(usage.total),
      used: this.formatBytes(usage.used),
      free: this.formatBytes(usage.free),
      usedPercent: usage.usedPercent,
      recommendedFree: this.formatBytes(usage.recommendedFree),
    };
  }

  private formatBytes(bytes: number): string {
    const safeBytes = this.toNonNegative(bytes);
    if (safeBytes === 0) {
      return '0 B';
    }

    let value = safeBytes;
    let unitIndex = 0;
    while (value >= 1024 && unitIndex < SIZE_UNITS.length - 1) {
      value /= 1024;
      unitIndex += 1;
    }

    const precision = unitIndex === 0 ? 0 : 2;
    return `${value.toFixed(precision)} ${SIZE_UNITS[unitIndex]}`;
  }

  private calculatePercent(used: number, total: number): number {
    if (total <= 0) {
      return 0;
    }
    return Number(((used / total) * 100).toFixed(2));
  }

  private toNonNegative(value: unknown): number {
    return typeof value === 'number' && Number.isFinite(value)
      ? Math.max(0, value)
      : 0;
  }
}
