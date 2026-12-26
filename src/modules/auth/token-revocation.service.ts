import { Injectable } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { InjectModel } from '@nestjs/mongoose';
import { createHash } from 'node:crypto';
import { Model } from 'mongoose';
import { CacheService } from '../../infrastructure/cache/cache.service';
import {
  RevokedToken,
  RevokedTokenDocument,
} from './schemas/revoked-token.schema';
import { RevokedTokenKindEnum } from './enums/revoked-token.enum';
import { RevocationEntry, RevokeTokenOptions, TokenRevocationClaims } from '@common/interfaces/token-payload.interface';
import { runWithOptionalSession } from '@common/utils/mongo-session.util';



@Injectable()
export class TokenRevocationService {
  private readonly defaultCacheTtlSeconds: number;
  private readonly maxCacheTtlSeconds: number;

  constructor(
    @InjectModel(RevokedToken.name)
    private readonly revokedTokenModel: Model<RevokedTokenDocument>,
    private readonly cacheService: CacheService,
    configService: ConfigService,
  ) {
    this.defaultCacheTtlSeconds = configService.getOrThrow<number>(
      'cache.ttl.defaultSeconds',
    );
    this.maxCacheTtlSeconds = configService.getOrThrow<number>(
      'cache.ttl.maxSeconds',
    );
  }

  hashToken(rawToken: string): string {
    return createHash('sha256').update(rawToken).digest('hex');
  }

  async revokeToken(
    rawToken: string,
    options: RevokeTokenOptions = {},
  ): Promise<void> {
    const tokenKind = options.kind ?? RevokedTokenKindEnum.ACCESS;
    const expiresAt =
      typeof options.exp === 'number' && Number.isFinite(options.exp)
        ? new Date(options.exp * 1000)
        : undefined;
    const cacheTtlSeconds = this.resolveCacheTtlSeconds(options.exp);
    const shouldRevokeSession = options.revokeSession ?? true;

    const entries: RevocationEntry[] = [
      {
        key: this.buildTokenKey(rawToken),
        kind: tokenKind,
        userId: options.userId,
        jti: options.jti,
        sid: options.sid,
        expiresAt,
      },
    ];

    if (options.jti) {
      entries.push({
        key: this.buildJtiKey(options.jti),
        kind: tokenKind,
        userId: options.userId,
        jti: options.jti,
        sid: options.sid,
        expiresAt,
      });
    }

    if (shouldRevokeSession && options.sid) {
      entries.push({
        key: this.buildSidKey(options.sid),
        kind: RevokedTokenKindEnum.SESSION,
        userId: options.userId,
        sid: options.sid,
        // Keep session revocations without premature expiry if the refresh token
        // may outlive the access token that initiated logout.
        expiresAt:
          tokenKind === RevokedTokenKindEnum.REFRESH ? expiresAt : undefined,
      });
    }

    const revokedAt = new Date();
    await runWithOptionalSession(this.revokedTokenModel, async (session) => {
      for (const entry of entries) {
        try {
          await this.revokedTokenModel
            .updateOne(
              { key: entry.key },
              {
                $setOnInsert: {
                  key: entry.key,
                  kind: entry.kind,
                  ...(entry.userId ? { userId: entry.userId } : {}),
                  ...(entry.jti ? { jti: entry.jti } : {}),
                  ...(entry.sid ? { sid: entry.sid } : {}),
                  revokedAt,
                  ...(entry.expiresAt ? { expiresAt: entry.expiresAt } : {}),
                },
              },
              { upsert: true, ...(session ? { session } : {}) },
            )
            .exec();
        } catch (error) {
          // Concurrent revocations of the same key can race on the unique index.
          if ((error as { code?: number }).code !== 11000) {
            throw error;
          }
        }
      }
    });

    await Promise.all(
      entries.map((entry) =>
        this.cacheService.set(
          this.buildRevokedCacheKey(entry.key),
          true,
          cacheTtlSeconds,
        ),
      ),
    );
  }

  async isTokenRevoked(
    rawToken: string,
    claims: TokenRevocationClaims = {},
  ): Promise<boolean> {
    const keys = [this.buildTokenKey(rawToken)];
    if (claims.jti) {
      keys.push(this.buildJtiKey(claims.jti));
    }
    if (claims.sid) {
      keys.push(this.buildSidKey(claims.sid));
    }

    const cachedFlags = await Promise.all(
      keys.map((key) =>
        this.cacheService.get<boolean>(this.buildRevokedCacheKey(key)),
      ),
    );
    if (cachedFlags.some((flag) => flag === true)) {
      return true;
    }

    const existingEntries = await this.revokedTokenModel
      .find({ key: { $in: keys } })
      .select({ key: 1, _id: 0 })
      .lean()
      .exec();
    if (existingEntries.length > 0) {
      await Promise.all(
        existingEntries.map((entry) =>
          this.cacheService.set(
            this.buildRevokedCacheKey(entry.key),
            true,
            this.defaultCacheTtlSeconds,
          ),
        ),
      );
      return true;
    }

    return false;
  }

  async cacheUserSession(
    userId: string,
    sessionData: Record<string, unknown>,
    ttlSeconds: number = this.defaultCacheTtlSeconds,
    sid?: string,
  ): Promise<void> {
    const safeTtl = Math.min(
      Math.max(1, Math.floor(ttlSeconds)),
      this.maxCacheTtlSeconds,
    );
    const writes = [
      this.cacheService.set(this.buildUserCacheKey(userId), sessionData, safeTtl),
    ];
    if (sid) {
      writes.push(
        this.cacheService.set(
          this.buildSessionCacheKey(sid),
          sessionData,
          safeTtl,
        ),
      );
    }
    await Promise.all(writes);
  }

  async clearUserAuthCache(userId: string, sid?: string): Promise<void> {
    const deletions = [this.cacheService.delete(this.buildUserCacheKey(userId))];
    if (sid) {
      deletions.push(this.cacheService.delete(this.buildSessionCacheKey(sid)));
    }
    await Promise.all(deletions);
  }

  private buildTokenKey(rawToken: string): string {
    return `token:${this.hashToken(rawToken)}`;
  }

  private buildJtiKey(jti: string): string {
    return `jti:${jti}`;
  }

  private buildSidKey(sid: string): string {
    return `sid:${sid}`;
  }

  private buildRevokedCacheKey(key: string): string {
    return `auth:revoked:${key}`;
  }

  private buildUserCacheKey(userId: string): string {
    return `auth:user:${userId}`;
  }

  private buildSessionCacheKey(sid: string): string {
    return `auth:session:${sid}`;
  }

  private resolveCacheTtlSeconds(exp?: number): number {
    if (typeof exp !== 'number' || !Number.isFinite(exp)) {
      return this.defaultCacheTtlSeconds;
    }
    const remainingSeconds = Math.ceil(exp - Date.now() / 1000);
    if (remainingSeconds < 1) {
      return 60;
    }
    return Math.min(remainingSeconds, this.maxCacheTtlSeconds);
  }
}
