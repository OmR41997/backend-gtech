import type { CallHandler, ExecutionContext } from '@nestjs/common';
import { firstValueFrom, of } from 'rxjs';
import { TransformInterceptor } from './transform.interceptor';

describe('TransformInterceptor', () => {
  const context = {} as ExecutionContext;

  async function transform<T>(result: T) {
    const handler: CallHandler<T> = { handle: () => of(result) };
    return firstValueFrom(
      new TransformInterceptor<unknown>().intercept(context, handler),
    );
  }

  it('wraps array results without adding metadata', async () => {
    const items = [{ id: 1 }];

    await expect(transform(items)).resolves.toEqual({ data: items });
  });

  it('preserves metadata returned by a service', async () => {
    const result = {
      data: [{ id: 1 }],
      meta: { page: 1, limit: 10, count: 1, totalPages: 1 },
    };

    await expect(transform(result)).resolves.toEqual(result);
  });

  it('omits metadata when the service does not return it', async () => {
    const data = [{ id: 1 }];

    await expect(transform({ data })).resolves.toEqual({ data });
  });

  it('formats timestamps according to request query timestamp options', async () => {
    const createdAt = new Date('2026-12-25T10:30:00.000Z');
    const handler: CallHandler = { handle: () => of({ id: 'USR-1', createdAt }) };

    const invoiceContext = {
      switchToHttp: () => ({
        getRequest: () => ({
          query: { localType: 'en-IN', purpose: 'invoice' },
        }),
      }),
    } as unknown as ExecutionContext;
    const isoContext = {
      switchToHttp: () => ({
        getRequest: () => ({
          query: { timestamp: { localType: 'en-IN', purpose: 'iso-8601' } },
        }),
      }),
    } as unknown as ExecutionContext;

    const invoiceResult = (await firstValueFrom(
      new TransformInterceptor<unknown>().intercept(invoiceContext, handler),
    )) as { data: { createdAt: unknown } };
    const isoResult = (await firstValueFrom(
      new TransformInterceptor<unknown>().intercept(isoContext, handler),
    )) as { data: { createdAt: unknown } };

    expect(typeof invoiceResult.data.createdAt).toBe('string');
    expect(invoiceResult.data.createdAt).toMatch(/25\/12\/2026/);
    expect(isoResult.data.createdAt).toBe('2026-12-25T10:30:00.000Z');
  });
});
