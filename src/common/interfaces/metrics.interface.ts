export type HealthStatus = 'healthy' | 'warning' | 'critical';
export type RequirementStatus =
  | 'ok'
  | 'below-recommended'
  | 'below-minimum'
  | 'unknown';

export interface UsageSummary {
  total: string;
  used: string;
  free: string;
  usedPercent: number;
  recommendedFree: string;
}

export interface MemoryMetrics extends UsageSummary {
  processRss: string;
  heapUsed: string;
  heapTotal: string;
}

export interface DatabaseMetrics {
  status: 'connected' | 'unavailable';
  collections?: number;
  documents?: number;
  dataSize?: string;
  storageSize?: string;
  indexSize?: string;
  totalSize?: string;
}

export interface CacheMetrics {
  entries: string;
  used: string;
  max: string;
  usedPercent: number;
}

export interface RequirementCheck {
  minimum: string;
  recommended: string;
  status: RequirementStatus;
}

export interface RequirementProfile {
  disk: RequirementCheck;
  memory: RequirementCheck;
}

export interface ServerMetricsResponse {
  status: HealthStatus;
  ready: boolean;
  warnings: string[];
  runtime: {
    node: string;
    minNode: string;
    uptimeSeconds: number;
  };
  disk: UsageSummary | null;
  memory: MemoryMetrics;
  database: DatabaseMetrics;
  cache: CacheMetrics | null;
  requirements: {
    apiOnly: RequirementProfile;
    withLocalDatabase: RequirementProfile;
  };
  meta: {
    cached: boolean;
    cacheTtlMs: number;
    thresholds: {
      warningPercent: number;
      criticalPercent: number;
    };
    timestamp: string;
  };
}
