import { Test, TestingModule } from '@nestjs/testing';
import { INestApplication } from '@nestjs/common';
import request from 'supertest';
import { App } from 'supertest/types';
import { AppModule } from './../src/app.module';

describe('AppController (e2e)', () => {
  let app: INestApplication<App>;

  beforeEach(async () => {
    const moduleFixture: TestingModule = await Test.createTestingModule({
      imports: [AppModule],
    }).compile();

    app = moduleFixture.createNestApplication();
    await app.init();
  });

  it('/ (GET)', () => {
    return request(app.getHttpServer())
      .get('/')
      .expect(200)
      .expect(({ body }) => {
        expect(body.data.message).toBe('API is healthy');
        expect(body.data.visitCount).toBe(1);
        expect(typeof body.data.version).toBe('string');
        expect(typeof body.data.timestamp).toBe('string');
      });
  });

  it('/health (GET)', () => {
    return request(app.getHttpServer())
      .get('/health')
      .expect(200)
      .expect(({ body }) => {
        expect(body.data.message).toBe('API is healthy');
        expect(body.data.visitCount).toBe(1);
      });
  });

  it('/metrics (GET)', () => {
    return request(app.getHttpServer())
      .get('/metrics')
      .expect(200)
      .expect(({ body }) => {
        expect(['healthy', 'warning', 'critical']).toContain(body.data.status);
        expect(typeof body.data.ready).toBe('boolean');
        expect(Array.isArray(body.data.warnings)).toBe(true);
        expect(body.data.runtime.minNode).toBe('>= 20');
        expect(typeof body.data.memory.total).toBe('string');
        expect(typeof body.data.memory.processRss).toBe('string');
        expect(['connected', 'unavailable']).toContain(
          body.data.database.status,
        );
        expect(typeof body.data.requirements.apiOnly.disk.minimum).toBe(
          'string',
        );
        expect(typeof body.data.meta.cached).toBe('boolean');
        expect(typeof body.data.meta.timestamp).toBe('string');
      });
  });

  afterEach(async () => {
    await app.close();
  });
});
