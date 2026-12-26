import { Test, TestingModule } from '@nestjs/testing';
import { getConnectionToken } from '@nestjs/mongoose';
import { jest } from '@jest/globals';
import { ConnectionStates } from 'mongoose';
import { AppController } from './app.controller';
import { AppService } from './app.service';
import { CacheService } from './infrastructure/cache/cache.service';

describe('AppController', () => {
  let appController: AppController;

  beforeEach(async () => {
    const app: TestingModule = await Test.createTestingModule({
      controllers: [AppController],
      providers: [AppService],
    }).compile();

    appController = app.get<AppController>(AppController);
  });

  afterEach(() => {
    jest.restoreAllMocks();
  });

  describe('health', () => {
    it('should return health status and increment visit count', () => {
      const first = appController.getHealth();
      const second = appController.getHealth();

      expect(first.message).toBe('API is healthy');
      expect(first.visitCount).toBe(1);
      expect(typeof first.version).toBe('string');
      expect(Number.isNaN(Date.parse(first.timestamp))).toBe(false);
      expect(second.visitCount).toBe(2);
    });
  });

  describe('metrics', () => {
    it('should return clean metrics with unavailable database and null cache when dependencies are omitted', async () => {
      const result = await appController.getMetrics();

      expect(['warning', 'critical']).toContain(result.status);
      expect(result.warnings).toContain('Database metrics are unavailable.');
      expect(result.runtime.node).toBe(process.version);
      expect(result.runtime.minNode).toBe('>= 20');
      expect(result.runtime.uptimeSeconds).toBeGreaterThanOrEqual(0);
      expect(typeof result.memory.total).toBe('string');
      expect(typeof result.memory.processRss).toBe('string');
      expect(typeof result.memory.recommendedFree).toBe('string');
      expect(result.memory.usedPercent).toBeGreaterThanOrEqual(0);
      expect(result.memory.usedPercent).toBeLessThanOrEqual(100);
      expect(result.database).toEqual({ status: 'unavailable' });
      expect(result.cache).toBeNull();
      expect(result.requirements.apiOnly.disk).toMatchObject({
        minimum: '5.00 GB',
        recommended: '15.00 GB',
      });
      expect(result.requirements.apiOnly.memory).toMatchObject({
        minimum: '512.00 MB',
        recommended: '1.00 GB',
      });
      expect(result.requirements.withLocalDatabase.disk).toMatchObject({
        minimum: '20.00 GB',
        recommended: '40.00 GB',
      });
      expect(result.requirements.withLocalDatabase.memory).toMatchObject({
        minimum: '2.00 GB',
        recommended: '4.00 GB',
      });
      expect(result.meta.cached).toBe(false);
      expect(result.meta.cacheTtlMs).toBe(5_000);
      expect(result.meta.thresholds).toEqual({
        warningPercent: 75,
        criticalPercent: 90,
      });
      expect(Number.isNaN(Date.parse(result.meta.timestamp))).toBe(false);
    });

    it('should include database and cache metrics when connected', async () => {
      const mockConnection = {
        readyState: ConnectionStates.connected,
        db: {
          stats: jest.fn(async () => ({
            collections: 5,
            objects: 120,
            dataSize: 1024,
            storageSize: 4096,
            indexSize: 2048,
          })),
        },
      };
      const mockCacheService = {
        getStats: jest.fn(() => ({
          entries: 3,
          maxEntries: 100,
          usedBytes: 512,
          maxBytes: 1024,
        })),
      };

      const app: TestingModule = await Test.createTestingModule({
        controllers: [AppController],
        providers: [
          AppService,
          { provide: getConnectionToken(), useValue: mockConnection },
          { provide: CacheService, useValue: mockCacheService },
        ],
      }).compile();

      const result = await app.get<AppController>(AppController).getMetrics();

      expect(result.database).toEqual({
        status: 'connected',
        collections: 5,
        documents: 120,
        dataSize: '1.00 KB',
        storageSize: '4.00 KB',
        indexSize: '2.00 KB',
        totalSize: '6.00 KB',
      });
      expect(result.cache).toEqual({
        entries: '3 / 100',
        used: '512 B',
        max: '1.00 KB',
        usedPercent: 50,
      });
    });

    it('should report warning and critical status when usage crosses thresholds', async () => {
      const warningCache = {
        getStats: jest.fn(() => ({
          entries: 80,
          maxEntries: 100,
          usedBytes: 800,
          maxBytes: 1000,
        })),
      };
      const warningApp: TestingModule = await Test.createTestingModule({
        controllers: [AppController],
        providers: [
          AppService,
          { provide: CacheService, useValue: warningCache },
        ],
      }).compile();

      const warningResult = await warningApp
        .get<AppController>(AppController)
        .getMetrics();
      expect(warningResult.warnings).toContain(
        'Local cache usage is elevated (80% used, warning at 75%).',
      );

      const criticalCache = {
        getStats: jest.fn(() => ({
          entries: 95,
          maxEntries: 100,
          usedBytes: 950,
          maxBytes: 1000,
        })),
      };
      const criticalApp: TestingModule = await Test.createTestingModule({
        controllers: [AppController],
        providers: [
          AppService,
          { provide: CacheService, useValue: criticalCache },
        ],
      }).compile();

      const criticalResult = await criticalApp
        .get<AppController>(AppController)
        .getMetrics();
      expect(criticalResult.status).toBe('critical');
      expect(criticalResult.ready).toBe(false);
      expect(criticalResult.warnings).toContain(
        'Local cache usage is critical (95% used, critical at 90%).',
      );
    });

    it('should cache metrics snapshot briefly and refresh after TTL expires', async () => {
      const now = jest.spyOn(Date, 'now').mockReturnValue(10_000);
      const dbStats = jest.fn(async () => ({
        collections: 2,
        objects: 10,
        dataSize: 512,
        storageSize: 1024,
        indexSize: 512,
      }));
      const mockConnection = {
        readyState: ConnectionStates.connected,
        db: { stats: dbStats },
      };

      const app: TestingModule = await Test.createTestingModule({
        controllers: [AppController],
        providers: [
          AppService,
          { provide: getConnectionToken(), useValue: mockConnection },
        ],
      }).compile();

      const controller = app.get<AppController>(AppController);
      const first = await controller.getMetrics();
      const second = await controller.getMetrics();

      expect(first.meta.cached).toBe(false);
      expect(second.meta.cached).toBe(true);
      expect(dbStats).toHaveBeenCalledTimes(1);

      now.mockReturnValue(15_001);
      const third = await controller.getMetrics();

      expect(third.meta.cached).toBe(false);
      expect(dbStats).toHaveBeenCalledTimes(2);
    });

    it('should report database as unavailable when db.stats throws', async () => {
      const mockConnection = {
        readyState: ConnectionStates.connected,
        db: {
          stats: jest.fn(async () => {
            throw new Error('not authorized');
          }),
        },
      };

      const app: TestingModule = await Test.createTestingModule({
        controllers: [AppController],
        providers: [
          AppService,
          { provide: getConnectionToken(), useValue: mockConnection },
        ],
      }).compile();

      const result = await app.get<AppController>(AppController).getMetrics();

      expect(result.database).toEqual({ status: 'unavailable' });
    });
  });
});
