import {
  THROTTLE_OPTIONS,
  THROTTLE_PROFILE,
} from '@common/constants/throttle.constant';
import {
  RequestCount,
  ThrottleOptions,
  ThrottleSettings,
} from '@common/interfaces/throttle.interface';
import { ThrottleKeyBy, ThrottleProfile } from '@common/types/throttle.type';
import { hashValue } from '@common/utils/crypto.util';
import {
  ExecutionContext,
  HttpException,
  HttpStatus,
  Injectable,
} from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { Reflector } from '@nestjs/core';
import type { Request, Response } from 'express';

@Injectable()
export class ThrottleGuard {
  private readonly requestCounts = new Map<string, RequestCount>();
  private requestsSinceCleanup = 0;

  constructor(
    private readonly configService: ConfigService,
    private readonly reflector: Reflector,
  ) {}

  canActivate(context: ExecutionContext): boolean {
    const options = this.reflector.getAllAndOverride<ThrottleOptions>(
      THROTTLE_OPTIONS,
      [context.getHandler(), context.getClass()],
    );
    const profile =
      options?.profile ??
      this.reflector.getAllAndOverride<ThrottleProfile>(THROTTLE_PROFILE, [
        context.getHandler(),
        context.getClass(),
      ]) ??
      'default';
    const settings = this.resolveSettings(profile, options);
    const request = context.switchToHttp().getRequest<Request>();
    const response = context.switchToHttp().getResponse<Response>();
    const key = this.buildKey(context, request, profile, options);
    const now = Date.now();

    this.cleanupExpiredEntries(now);

    let requestCount = this.requestCounts.get(key);
    if (requestCount === undefined || requestCount.expiresAt <= now) {
      requestCount = {
        count: 0,
        expiresAt: now + settings.windowMs,
      };
      this.requestCounts.set(key, requestCount);
    }

    requestCount.count += 1;
    if (requestCount.count > settings.limit) {
      const retryAfterSeconds = Math.max(
        1,
        Math.ceil((requestCount.expiresAt - now) / 1000),
      );
      const unit = retryAfterSeconds === 1 ? 'second' : 'seconds';
      response.setHeader('Retry-After', retryAfterSeconds);
      throw new HttpException(
        {
          error: 'Too Many Requests',
          message:
            profile === 'otpResend'
              ? `Too many requests. Please wait ${retryAfterSeconds} ${unit} before requesting another code.`
              : `Too many requests. Please try again in ${retryAfterSeconds} ${unit}.`,
          retryAfterSeconds,
        },
        HttpStatus.TOO_MANY_REQUESTS,
      );
    }

    return true;
  }

  private resolveSettings(
    profile: ThrottleProfile,
    options?: ThrottleOptions,
  ): ThrottleSettings {
    const base =
      profile === 'auth'
        ? this.configService.getOrThrow<ThrottleSettings>('throttle.auth')
        : profile === 'otpResend'
          ? this.configService.getOrThrow<ThrottleSettings>(
              'throttle.otpResend',
            )
          : this.configService.getOrThrow<ThrottleSettings>('throttle');

    return {
      limit: options?.limit ?? base.limit,
      windowMs: options?.windowMs ?? base.windowMs,
    };
  }

  private buildKey(
    context: ExecutionContext,
    request: Request,
    profile: ThrottleProfile,
    options?: ThrottleOptions,
  ): string {
    const controllerName = context.getClass().name;
    const clientIp = request.ip ?? request.socket.remoteAddress ?? 'unknown';
    const keyBy: ThrottleKeyBy =
      options?.keyBy ?? (profile === 'otpResend' ? 'identifier' : 'ip');

    if (keyBy === 'ip' && !options) {
      return `${controllerName}:${clientIp}`;
    }

    const handlerName = context.getHandler().name || 'handler';
    const identifier = this.extractIdentifier(request, options?.identifierField);

    if (keyBy === 'identifier' && identifier) {
      return `${controllerName}:${handlerName}:id:${hashValue(identifier)}`;
    }

    if (keyBy === 'ipAndIdentifier' && identifier) {
      return `${controllerName}:${handlerName}:ip:${clientIp}:id:${hashValue(identifier)}`;
    }

    return `${controllerName}:${handlerName}:ip:${clientIp}`;
  }

  private extractIdentifier(
    request: Request,
    field = 'identifier',
  ): string | undefined {
    const body = request.body as Record<string, unknown> | undefined;
    const rawValue = body?.[field];
    if (typeof rawValue !== 'string') {
      return undefined;
    }
    const normalized = rawValue.trim().toLowerCase();
    return normalized.length > 0 ? normalized : undefined;
  }

  private cleanupExpiredEntries(now: number): void {
    this.requestsSinceCleanup += 1;
    if (this.requestsSinceCleanup < 256) {
      return;
    }

    this.requestsSinceCleanup = 0;
    for (const [key, requestCount] of this.requestCounts) {
      if (requestCount.expiresAt <= now) {
        this.requestCounts.delete(key);
      }
    }
  }
}