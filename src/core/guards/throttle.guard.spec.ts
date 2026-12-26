import type { ExecutionContext } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { Reflector } from '@nestjs/core';
import { jest } from '@jest/globals';
import { ThrottleGuard } from './throttle.guard';
import {
  UseThrottle,
  UseThrottleProfile,
} from '../decorators/throttle.decorator';

class TestController {}
class AuthController {}
class OtpController {
  resend() {}
  custom() {}
}

describe('ThrottleGuard', () => {
  it('allows requests up to the configured default limit and rejects the next', () => {
    const guard = createGuard();
    const response = { setHeader: jest.fn() };
    const context = createContext(TestController, response);

    expect(guard.canActivate(context)).toBe(true);
    expect(guard.canActivate(context)).toBe(true);
    expect(() => guard.canActivate(context)).toThrow('Too many requests');
    expect(response.setHeader).toHaveBeenCalledWith(
      'Retry-After',
      expect.any(Number),
    );
  });

  it('uses the auth profile configured on its controller', () => {
    UseThrottleProfile('auth')(AuthController);
    const guard = createGuard();
    const context = createContext(AuthController);

    expect(guard.canActivate(context)).toBe(true);
    expect(() => guard.canActivate(context)).toThrow('Too many requests');
  });

  it('keys otpResend profile per normalized identifier across IPs', () => {
    const descriptor = Object.getOwnPropertyDescriptor(
      OtpController.prototype,
      'resend',
    )!;
    const handler = descriptor.value as (...args: unknown[]) => unknown;
    UseThrottleProfile('otpResend')(OtpController.prototype, 'resend', descriptor);
    const guard = createGuard();

    const firstContext = createContext(
      OtpController,
      { setHeader: jest.fn() },
      { body: { identifier: '  USER@Example.com ' }, ip: '10.0.0.1' },
      handler,
    );
    const sameIdentifierDiffIp = createContext(
      OtpController,
      { setHeader: jest.fn() },
      { body: { identifier: 'user@example.com' }, ip: '10.0.0.2' },
      handler,
    );
    const otherIdentifierSameIp = createContext(
      OtpController,
      { setHeader: jest.fn() },
      { body: { identifier: 'other@example.com' }, ip: '10.0.0.1' },
      handler,
    );

    expect(guard.canActivate(firstContext)).toBe(true);
    let thrown: unknown;
    try {
      guard.canActivate(sameIdentifierDiffIp);
    } catch (error) {
      thrown = error;
    }
    expect(thrown).toBeInstanceOf(Error);
    expect((thrown as { getResponse: () => unknown }).getResponse()).toEqual({
      error: 'Too Many Requests',
      message: expect.stringMatching(
        /^Too many requests\. Please wait \d+ seconds? before requesting another code\.$/,
      ),
      retryAfterSeconds: expect.any(Number),
    });
    expect(guard.canActivate(otherIdentifierSameIp)).toBe(true);
  });

  it('supports inline UseThrottle overrides with custom identifierField', () => {
    const descriptor = Object.getOwnPropertyDescriptor(
      OtpController.prototype,
      'custom',
    )!;
    const handler = descriptor.value as (...args: unknown[]) => unknown;
    UseThrottle({
      limit: 1,
      windowMs: 60_000,
      keyBy: 'identifier',
      identifierField: 'email',
    })(OtpController.prototype, 'custom', descriptor);
    const guard = createGuard();

    const first = createContext(
      OtpController,
      { setHeader: jest.fn() },
      { body: { email: 'a@example.com' } },
      handler,
    );
    const second = createContext(
      OtpController,
      { setHeader: jest.fn() },
      { body: { email: 'A@example.com' } },
      handler,
    );

    expect(guard.canActivate(first)).toBe(true);
    expect(() => guard.canActivate(second)).toThrow('Too many requests');
  });

  it('falls back to IP when otpResend identifier is missing', () => {
    const descriptor = Object.getOwnPropertyDescriptor(
      OtpController.prototype,
      'resend',
    )!;
    const handler = descriptor.value as (...args: unknown[]) => unknown;
    UseThrottleProfile('otpResend')(OtpController.prototype, 'resend', descriptor);
    const guard = createGuard();

    const first = createContext(
      OtpController,
      { setHeader: jest.fn() },
      { body: {}, ip: '10.0.0.5' },
      handler,
    );
    const second = createContext(
      OtpController,
      { setHeader: jest.fn() },
      { body: {}, ip: '10.0.0.5' },
      handler,
    );

    expect(guard.canActivate(first)).toBe(true);
    expect(() => guard.canActivate(second)).toThrow('Too many requests');
  });
});

function createGuard(): ThrottleGuard {
  const configService = new ConfigService({
    throttle: {
      limit: 2,
      windowMs: 60_000,
      auth: {
        limit: 1,
        windowMs: 60_000,
      },
      otpResend: {
        limit: 1,
        windowMs: 60_000,
      },
    },
  });
  return new ThrottleGuard(configService, new Reflector());
}

function createContext(
  controller: typeof TestController | typeof AuthController | typeof OtpController,
  response = { setHeader: jest.fn() },
  overrides: { ip?: string; body?: Record<string, unknown> } = {},
  handler: (...args: unknown[]) => unknown = () => undefined,
): ExecutionContext {
  const request = {
    ip: overrides.ip ?? '127.0.0.1',
    socket: { remoteAddress: overrides.ip ?? '127.0.0.1' },
    body: overrides.body,
  };
  const httpHost = {
    getRequest: () => request,
    getResponse: () => response,
    getNext: () => undefined,
  };

  return {
    getArgs: () => [],
    getArgByIndex: () => undefined,
    switchToHttp: () => httpHost,
    switchToRpc: () => ({
      getData: () => undefined,
      getContext: () => undefined,
    }),
    switchToWs: () => ({
      getData: () => undefined,
      getClient: () => undefined,
      getPattern: () => '',
    }),
    getType: () => 'http',
    getClass: () => controller,
    getHandler: () => handler,
  } as unknown as ExecutionContext;
}
