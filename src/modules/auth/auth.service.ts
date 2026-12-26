import { AccessTokenPayload, RefreshTokenPayload } from '@common/interfaces/token-payload.interface';
import { RegisterDto } from './dto/register.dto';
import { LoginDto } from './dto/login.dto';
import { UsersService } from '@module/users/users.service';
import {
  BadRequestException,
  ConflictException,
  Injectable,
  Logger,
  NotFoundException,
  UnauthorizedException,
} from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { JwtService, type JwtSignOptions } from '@nestjs/jwt';
import * as bcrypt from 'bcrypt';
import { randomBytes, scrypt, timingSafeEqual } from 'node:crypto';
import { ModuleEnum } from '@common/enums/module.enum';
import { StatusEnum } from '@common/enums/status.enum';
import {
  generateOtp,
  generateSecureToken,
  hashValue,
  verifyHashedValue,
} from '@common/utils/crypto.util';
import { Types } from 'mongoose';
import { AuthenticatedUser } from '@common/interfaces/authenticated.interface';
import { CrudAction } from '@common/types/crud-action.type';
import { PermissionScopeEnum } from '@module/roles/enums/permission-scope.enum';
import { PermissionMatrix } from '@module/roles/interfaces/role-permission.interface';
import { CacheService } from '../../infrastructure/cache/cache.service';
import { TokenRevocationService } from './token-revocation.service';
import { RevokedTokenKindEnum } from './enums/revoked-token.enum';
import { SCOPE_RANK } from '@common/constants/access-scope.constant';
import { RECEIVE_MEDIUM_TO_CONTACT_TYPE } from './constants/auth.constant';
import { PermissionEffectEnum } from '@module/roles/enums/permission-effect.enum';
import { ResetPasswordDto } from './dto/reset-password.dto';
import { ChangePasswordDto } from './dto/change-password.dto';
import { validatePartyChildPayload } from './dto/profile-resource.dto';
import { ResetVerificationDto } from './dto/reset-verification.dto';
import { UpdateMeDto } from './dto/update-me.dto';
import { ProfileResourceEnum } from './enums/profile-resource.enum';
import { RecieveTypeEnum, ResetTypeEnum } from './enums/reset.enum';
import { LoginRoleRecord } from './interfaces/login-role-record.interface';
import { PasswordResetRecord } from './interfaces/password-reset-record.interface';

@Injectable()
export class AuthService {
  private readonly logger = new Logger(AuthService.name);
  private readonly isDevelopment: boolean;
  private readonly resetOtpLength: number;
  private readonly resetOtpTtlSeconds: number;
  private readonly resetTokenByteLength: number;
  private readonly resetTokenTtlSeconds: number;
  private readonly resetResendCooldownSeconds: number;
  private readonly resetMaxAttempts: number;

  constructor(
    private readonly usersService: UsersService,
    private readonly jwtService: JwtService,
    private readonly configService: ConfigService,
    private readonly tokenRevocationService: TokenRevocationService,
    private readonly cacheService: CacheService,
  ) {
    this.isDevelopment =
      this.configService.get<string>('nodeEnv', 'development') === 'development';
    this.resetOtpLength = this.configService.get<number>(
      'passwordReset.otpLength',
      6,
    );
    this.resetOtpTtlSeconds = this.configService.get<number>(
      'passwordReset.otpTtlSeconds',
      10 * 60,
    );
    this.resetTokenByteLength = this.configService.get<number>(
      'passwordReset.tokenByteLength',
      32,
    );
    this.resetTokenTtlSeconds = this.configService.get<number>(
      'passwordReset.tokenTtlSeconds',
      15 * 60,
    );
    this.resetResendCooldownSeconds = this.configService.get<number>(
      'passwordReset.resendCooldownSeconds',
      60,
    );
    this.resetMaxAttempts = this.configService.get<number>(
      'passwordReset.maxAttempts',
      5,
    );
  }

  async register(dto: RegisterDto) {
    try {
      return await this.usersService.create(dto, { disallowSuperAdmin: true });
    } catch (error) {
      if ((error as { code?: number }).code === 11000) {
        throw new ConflictException('An account with this email already exists.');
      }
      throw error;
    }
  }

  async login(dto: LoginDto) {
    const email = dto.email.trim().toLowerCase();
    const roleCode = dto.roleCode?.trim().toLowerCase();
    let user;
    try {
      user = await this.usersService.findByEmail(email);
    } catch {
      throw new UnauthorizedException('Invalid email or password.');
    }
    if (
      user.status !== StatusEnum.ACTIVE ||
      !(await this.passwordMatches(dto.password, user.password))
    ) {
      throw new UnauthorizedException('Invalid email or password.');
    }

    let activeRole: LoginRoleRecord | undefined;
    let roleRecords: LoginRoleRecord[] = [];
    if (roleCode) {
      const assignedRoleIds = (user.roleId ?? []).map((roleId) => roleId.toString());
      const requestedRole = await this.usersService.findRoleByCode(
        roleCode,
        assignedRoleIds,
      );
      if (!requestedRole || requestedRole.status !== StatusEnum.ACTIVE) {
        throw new UnauthorizedException('The requested role does not exist or is inactive.');
      }
      if (!assignedRoleIds.includes(requestedRole._id.toString())) {
        throw new UnauthorizedException('The requested role is not assigned to this user.');
      }
      activeRole = requestedRole;
      roleRecords = [requestedRole];
    } else if (user.roleId?.length) {
      const assignedActiveRoles = await this.usersService.findActiveRolesByIds(
        user.roleId,
      );
      roleRecords = assignedActiveRoles;
      if (assignedActiveRoles.length === 1) {
        activeRole = assignedActiveRoles[0];
      }
    }

    const permission = this.extractAccessibleModules(roleRecords);

    const sessionId = this.generateTokenId();
    const tokens = await this.createTokenPair({
      sub: user._id.toString(),
      ...(activeRole ? {
        activeRoleId: activeRole._id.toString()
      } : {}),
      tokenType: 'access',
      sid: sessionId,
    });

    const avatar =
      user.partyId?.imageUrl ||
      `https://ui-avatars.com/api/?name=${encodeURIComponent(
        user.partyId?.displayName || 'User'
      )}&background=6C63FF&color=fff&bold=true&size=256&rounded=true&font-size=0.45`;

    const userResponse = {
      id: user.id,
      name: user.partyId?.displayName || user.partyId?.legalName || activeRole?.name || roleCode,
      email: user.email,
      role: activeRole?.rolecode || roleCode,
      avatar,
      status: user.status,
      permission,
    };

    await this.tokenRevocationService.cacheUserSession(
      user.id,
      {
        ...userResponse,
        sid: sessionId,
      },
      undefined,
      sessionId,
    );

    return {
      status: 200,
      success: true,
      message: 'Login successful.',
      user: userResponse,
      token: {
        access: tokens.accessToken,
        refresh: tokens.refreshToken,
      },
      timestamp: new Date().toISOString(),
    };
  }

  async refresh(token: string) {
    try {
      const refreshSecret = this.configService.getOrThrow<string>(
        'jwt.refreshSecret',
      );
      const payload = await this.jwtService.verifyAsync<RefreshTokenPayload>(
        token,
        {
          secret: refreshSecret,
          algorithms: ['HS256'],
        },
      );
      if (payload.tokenType !== 'refresh') throw new Error('Wrong token type');

      const isRevoked = await this.tokenRevocationService.isTokenRevoked(token, {
        jti: payload.jti,
        sid: payload.sid,
      });
      if (isRevoked) throw new Error('Refresh token revoked');

      const user = await this.usersService.findById(payload.sub);
      if (user.status !== StatusEnum.ACTIVE) throw new Error('Inactive account');

      const {
        exp: _exp,
        iat: _iat,
        nbf: _nbf,
        jti: _jti,
        tokenType: _tokenType,
        ...preservedClaims
      } = payload;

      const nextTokens = await this.createTokenPair({
        ...preservedClaims,
        tokenType: 'access',
        sid: payload.sid ?? this.generateTokenId(),
      });

      await this.tokenRevocationService.revokeToken(token, {
        userId: user.id,
        kind: RevokedTokenKindEnum.REFRESH,
        jti: payload.jti,
        sid: payload.sid,
        exp: payload.exp,
        revokeSession: false,
      });

      return nextTokens;
    } catch {
      throw new UnauthorizedException('Refresh token is invalid or expired.');
    }
  }

  async changePassword(userId: string, dto: ChangePasswordDto) {
    if (dto.newPassword !== dto.confirmPassword) {
      throw new BadRequestException(
        'New password and confirm password do not match.',
      );
    }

    if (dto.newPassword === dto.oldPassword) {
      throw new BadRequestException(
        'New password must be different from old password.',
      );
    }

    const user = await this.usersService.findPasswordCredentialsById(userId);
    if (user.status !== StatusEnum.ACTIVE) {
      throw new UnauthorizedException('User account is inactive.');
    }

    const [isOldPasswordValid, hashedNewPassword] = await Promise.all([
      this.passwordMatches(dto.oldPassword, user.password),
      this.usersService.hashPassword(dto.newPassword),
    ]);
    if (!isOldPasswordValid) {
      throw new UnauthorizedException('Current password is incorrect.');
    }

    await this.usersService.updatePasswordHash(user.id, hashedNewPassword);
    await this.tokenRevocationService.clearUserAuthCache(user.id);

    return {
      status: 200,
      success: true,
      message: 'Password changed successfully.',
      data: {
        userId: user.id,
      },
      timestamp: new Date().toISOString(),
    };
  }

  async resetPassword(dto: ResetPasswordDto) {
    const contactType = RECEIVE_MEDIUM_TO_CONTACT_TYPE[dto.medium];
    if (!contactType) {
      throw new BadRequestException('Invalid reset delivery medium.');
    }

    if (
      dto.type !== ResetTypeEnum.OTP &&
      dto.type !== ResetTypeEnum.TOKEN
    ) {
      throw new BadRequestException('Invalid reset type.');
    }

    const normalizedIdentifier = this.normalizeResetIdentifier(dto.identifier);
    const ttlSeconds =
      dto.type === ResetTypeEnum.OTP
        ? this.resetOtpTtlSeconds
        : this.resetTokenTtlSeconds;

    let user;
    try {
      user = await this.usersService.findByContact(
        contactType,
        normalizedIdentifier,
      );
    } catch (error) {
      if (!(error instanceof NotFoundException)) {
        throw error;
      }
      user = null;
    }

    if (user && user.status === StatusEnum.ACTIVE) {
      const expiresAt = new Date(Date.now() + ttlSeconds * 1000).toISOString();

      if (dto.type === ResetTypeEnum.OTP) {
        const otp = generateOtp(this.resetOtpLength);
        const record: PasswordResetRecord = {
          userId: user.id,
          type: ResetTypeEnum.OTP,
          medium: dto.medium,
          identifier: normalizedIdentifier,
          codeHash: hashValue(otp),
          attempts: 0,
          expiresAt,
        };

        await this.cacheService.set(
          this.buildResetOtpCacheKey(normalizedIdentifier),
          record,
          ttlSeconds,
        );

        if (this.isDevelopment) {
          this.logger.debug(
            `[DEV] Password reset OTP for ${normalizedIdentifier} (${dto.medium}): ${otp}`,
          );
        }

        // TODO: Send `otp` to `normalizedIdentifier` via future email/SMS OTP service based on `dto.medium`.
      } else {
        const resetToken = generateSecureToken(this.resetTokenByteLength);
        const tokenHash = hashValue(resetToken);
        await this.storeResetTokenRecord({
          userId: user.id,
          medium: dto.medium,
          identifier: normalizedIdentifier,
          tokenHash,
          expiresAt,
          ttlSeconds,
        });

        if (this.isDevelopment) {
          this.logger.debug(
            `[DEV] Password reset token for ${normalizedIdentifier} (${dto.medium}): ${resetToken}`,
          );
        }

        // TODO: Send password reset link/token (`resetToken`) to `normalizedIdentifier` via future email/SMS service based on `dto.medium`.
      }
    }

    return {
      status: 200,
      success: true,
      message:
        dto.type === ResetTypeEnum.OTP
          ? 'If an active account matches the provided contact, a password reset OTP will be sent.'
          : 'If an active account matches the provided contact, a password reset token will be sent.',
      data: {
        type: dto.type,
        medium: dto.medium,
        expiresInSeconds: ttlSeconds,
        resendAfterSeconds: this.resetResendCooldownSeconds,
      },
      timestamp: new Date().toISOString(),
    };
  }

  async resetVerification(dto: ResetVerificationDto) {
    const rawValue = dto.value?.trim();
    if (!rawValue) {
      throw new BadRequestException('Verification value is required.');
    }

    const hasNewPassword = dto.newPassword !== undefined;
    const hasConfirmPassword = dto.confirmPassword !== undefined;
    if (hasNewPassword !== hasConfirmPassword) {
      throw new BadRequestException(
        'Both newPassword and confirmPassword are required to reset password.',
      );
    }
    if (hasNewPassword && dto.newPassword !== dto.confirmPassword) {
      throw new BadRequestException(
        'New password and confirm password do not match.',
      );
    }

    let cacheKey: string;
    let record: PasswordResetRecord | undefined;

    if (dto.type === ResetTypeEnum.OTP) {
      const normalizedIdentifier = dto.identifier
        ? this.normalizeResetIdentifier(dto.identifier)
        : '';
      if (!normalizedIdentifier) {
        throw new BadRequestException(
          'Identifier is required when verifying an OTP.',
        );
      }

      cacheKey = this.buildResetOtpCacheKey(normalizedIdentifier);
      record = await this.cacheService.get<PasswordResetRecord>(cacheKey);
      if (
        !record ||
        record.type !== ResetTypeEnum.OTP ||
        Date.parse(record.expiresAt) <= Date.now()
      ) {
        if (record) {
          await this.cacheService.delete(cacheKey);
        }
        throw new UnauthorizedException('Invalid or expired OTP.');
      }

      if (record.attempts >= this.resetMaxAttempts) {
        await this.cacheService.delete(cacheKey);
        throw new UnauthorizedException(
          'Maximum OTP verification attempts exceeded. Please request a new OTP.',
        );
      }

      if (!verifyHashedValue(rawValue, record.codeHash)) {
        const nextAttempts = record.attempts + 1;
        if (nextAttempts >= this.resetMaxAttempts) {
          await this.cacheService.delete(cacheKey);
          throw new UnauthorizedException(
            'Maximum OTP verification attempts exceeded. Please request a new OTP.',
          );
        }

        const remainingSeconds = Math.max(
          1,
          Math.ceil((Date.parse(record.expiresAt) - Date.now()) / 1000),
        );
        await this.cacheService.set(
          cacheKey,
          { ...record, attempts: nextAttempts },
          remainingSeconds,
        );
        throw new UnauthorizedException('Invalid or expired OTP.');
      }
    } else if (dto.type === ResetTypeEnum.TOKEN) {
      const tokenHash = hashValue(rawValue);
      cacheKey = this.buildResetTokenCacheKey(tokenHash);
      record = await this.cacheService.get<PasswordResetRecord>(cacheKey);
      if (
        !record ||
        record.type !== ResetTypeEnum.TOKEN ||
        Date.parse(record.expiresAt) <= Date.now() ||
        !verifyHashedValue(rawValue, record.codeHash)
      ) {
        if (record) {
          await this.cacheService.delete(cacheKey);
        }
        throw new UnauthorizedException('Invalid or expired reset token.');
      }

      if (
        dto.identifier &&
        this.normalizeResetIdentifier(dto.identifier) !== record.identifier
      ) {
        throw new UnauthorizedException('Invalid or expired reset token.');
      }
    } else {
      throw new BadRequestException('Invalid reset type.');
    }

    await this.cacheService.delete(cacheKey);
    if (dto.type === ResetTypeEnum.TOKEN) {
      await this.cacheService.delete(
        this.buildActiveResetTokenKey(record.userId),
      );
    }

    if (hasNewPassword && dto.newPassword) {
      const user = await this.usersService.findById(record.userId);
      if (user.status !== StatusEnum.ACTIVE) {
        throw new UnauthorizedException('User account is inactive.');
      }

      if (await this.passwordMatches(dto.newPassword, user.password)) {
        throw new BadRequestException(
          'New password must be different from old password.',
        );
      }

      await this.usersService.update(user.id, { password: dto.newPassword });
      await this.tokenRevocationService.clearUserAuthCache(user.id);

      return {
        status: 200,
        success: true,
        message: 'Password reset successfully.',
        data: {
          verified: true,
          passwordReset: true,
        },
        timestamp: new Date().toISOString(),
      };
    }

    const nextResetToken = generateSecureToken(this.resetTokenByteLength);
    const nextTokenHash = hashValue(nextResetToken);
    const expiresAt = new Date(
      Date.now() + this.resetTokenTtlSeconds * 1000,
    ).toISOString();

    await this.storeResetTokenRecord({
      userId: record.userId,
      medium: record.medium,
      identifier: record.identifier,
      tokenHash: nextTokenHash,
      expiresAt,
      ttlSeconds: this.resetTokenTtlSeconds,
    });

    return {
      status: 200,
      success: true,
      message:
        'Verification successful. Use the reset token to set a new password.',
      data: {
        verified: true,
        resetToken: nextResetToken,
        expiresInSeconds: this.resetTokenTtlSeconds,
      },
      timestamp: new Date().toISOString(),
    };
  }

  async getCurrentUser(user: { userId: string, roleId?: string }) {
    const authUser: {
      _id?: Types.ObjectId;
      id?: string;
      roleId?: Types.ObjectId;
    } = Types.ObjectId.isValid(user.userId)
        ? { _id: new Types.ObjectId(user.userId) }
        : { id: user.userId };

    if (user.roleId && Types.ObjectId.isValid(user.roleId)) {
      authUser.roleId = new Types.ObjectId(user.roleId);
    }

    return this.usersService.getProfile(authUser);
  }

  async updateCurrentUser(
    user: { userId: string; roleId?: string },
    dto: UpdateMeDto,
  ) {
    await this.usersService.update(user.userId, dto);
    await this.tokenRevocationService.clearUserAuthCache(user.userId);
    return this.getCurrentUser(user);
  }

  async updateCurrentUserResource(
    user: { userId: string; roleId?: string },
    resource: ProfileResourceEnum,
    itemId: string,
    payload: Record<string, unknown>,
  ) {
    const dtoInstance = await validatePartyChildPayload(resource, payload);

    await this.usersService.updatePartyChild(
      user.userId,
      resource,
      itemId,
      dtoInstance,
    );
    await this.tokenRevocationService.clearUserAuthCache(user.userId);
    return this.getCurrentUser(user);
  }

  async removeCurrentUserResource(
    user: { userId: string; roleId?: string },
    resource: ProfileResourceEnum,
    itemId: string,
  ) {
    const result = await this.usersService.removePartyChild(
      user.userId,
      resource,
      itemId,
    );
    await this.tokenRevocationService.clearUserAuthCache(user.userId);
    return result;
  }

  async logout(params: {
    accessToken: string;
    user: AuthenticatedUser;
    refreshToken?: string;
    redirectUrl?: string;
  }) {
    const { accessToken, user, refreshToken, redirectUrl } = params;

    await this.tokenRevocationService.revokeToken(accessToken, {
      userId: user.id,
      kind: RevokedTokenKindEnum.ACCESS,
      jti: user.jti,
      sid: user.sid,
      exp: user.tokenExp,
    });

    const trimmedRefreshToken = refreshToken?.trim();
    let refreshSessionId: string | undefined;

    if (trimmedRefreshToken) {
      let refreshPayload: RefreshTokenPayload | undefined;
      try {
        const refreshSecret = this.configService.getOrThrow<string>(
          'jwt.refreshSecret',
        );
        refreshPayload = await this.jwtService.verifyAsync<RefreshTokenPayload>(
          trimmedRefreshToken,
          {
            secret: refreshSecret,
            algorithms: ['HS256'],
            ignoreExpiration: true,
          },
        );
      } catch {
        refreshPayload = undefined;
      }

      if (refreshPayload?.tokenType === 'refresh') {
        const refreshMatchesUser =
          refreshPayload.sub === user.id ||
          (await this.isSameUserId(refreshPayload.sub, user.id));
        if (!refreshMatchesUser) {
          throw new UnauthorizedException(
            'Refresh token does not belong to the authenticated user.',
          );
        }

        refreshSessionId = refreshPayload.sid;
        await this.tokenRevocationService.revokeToken(trimmedRefreshToken, {
          userId: user.id,
          kind: RevokedTokenKindEnum.REFRESH,
          jti: refreshPayload.jti,
          sid: refreshPayload.sid,
          exp: refreshPayload.exp,
        });
      }
    }

    await this.tokenRevocationService.clearUserAuthCache(user.id, user.sid);
    if (refreshSessionId && refreshSessionId !== user.sid) {
      await this.tokenRevocationService.clearUserAuthCache(
        user.id,
        refreshSessionId,
      );
    }

    const resolvedRedirectUrl = this.resolveLogoutRedirectUrl(
      redirectUrl,
      user.activeRoleCode,
    );

    return {
      status: 200,
      success: true,
      message: 'Logout successful.',
      data: {
        redirectUrl: resolvedRedirectUrl,
        clearCache: true,
        clearStorage: true,
      },
      timestamp: new Date().toISOString(),
    };
  }

  private resolveLogoutRedirectUrl(
    requestedRedirectUrl?: string,
    roleCode?: string,
  ): string {
    const trimmed = requestedRedirectUrl?.trim();
    if (trimmed) {
      if (this.isSafeRedirectUrl(trimmed)) {
        return trimmed;
      }
      throw new BadRequestException('Invalid redirectUrl.');
    }

    // Fallback URL by user condition (roleCode); defaults to empty string '' when unset.
    const roleRedirectUrls: Record<string, string> = {};
    return (roleCode && roleRedirectUrls[roleCode]) || '';
  }

  private isSafeRedirectUrl(url: string): boolean {
    if (url.startsWith('/') && !url.startsWith('//')) {
      return true;
    }

    try {
      const parsed = new URL(url);
      return parsed.protocol === 'http:' || parsed.protocol === 'https:';
    } catch {
      return false;
    }
  }

  private async isSameUserId(subject: string, userId: string): Promise<boolean> {
    if (subject === userId) {
      return true;
    }
    try {
      const subjectUser = await this.usersService.findById(subject);
      return subjectUser.id === userId || subjectUser._id.toString() === userId;
    } catch {
      return false;
    }
  }

  private async createTokenPair(payload: AccessTokenPayload) {
    const accessSecret = this.configService.getOrThrow<string>(
      'jwt.accessSecret',
    );
    const refreshSecret = this.configService.getOrThrow<string>(
      'jwt.refreshSecret',
    );
    const accessExpiresIn = this.configService.get<string>(
      'jwt.accessExpiresIn',
      '7d',
    ) as JwtSignOptions['expiresIn'];
    const refreshExpiresIn = this.configService.get<string>(
      'jwt.refreshExpiresIn',
      '7d',
    ) as JwtSignOptions['expiresIn'];

    const {
      exp: _exp,
      iat: _iat,
      nbf: _nbf,
      jti: _jti,
      tokenType: _tokenType,
      ...baseClaims
    } = payload;

    const sessionId = baseClaims.sid ?? this.generateTokenId();
    const accessToken = await this.jwtService.signAsync(
      {
        ...baseClaims,
        tokenType: 'access' as const,
        sid: sessionId,
        jti: this.generateTokenId(),
      },
      { secret: accessSecret, expiresIn: accessExpiresIn, algorithm: 'HS256' },
    );
    const refreshToken = await this.jwtService.signAsync(
      {
        ...baseClaims,
        tokenType: 'refresh' as const,
        sid: sessionId,
        jti: this.generateTokenId(),
      },
      { secret: refreshSecret, expiresIn: refreshExpiresIn, algorithm: 'HS256' },
    );
    return { accessToken, refreshToken };
  }

  private async storeResetTokenRecord(params: {
    userId: string;
    medium: RecieveTypeEnum;
    identifier: string;
    tokenHash: string;
    expiresAt: string;
    ttlSeconds: number;
  }): Promise<void> {
    const activeTokenKey = this.buildActiveResetTokenKey(params.userId);
    const previousTokenHash = await this.cacheService.get<string>(activeTokenKey);
    if (previousTokenHash) {
      await this.cacheService.delete(
        this.buildResetTokenCacheKey(previousTokenHash),
      );
    }

    const record: PasswordResetRecord = {
      userId: params.userId,
      type: ResetTypeEnum.TOKEN,
      medium: params.medium,
      identifier: params.identifier,
      codeHash: params.tokenHash,
      attempts: 0,
      expiresAt: params.expiresAt,
    };

    await Promise.all([
      this.cacheService.set(
        this.buildResetTokenCacheKey(params.tokenHash),
        record,
        params.ttlSeconds,
      ),
      this.cacheService.set(activeTokenKey, params.tokenHash, params.ttlSeconds),
    ]);
  }

  private normalizeResetIdentifier(identifier: string): string {
    return identifier.trim().toLowerCase();
  }

  private buildResetOtpCacheKey(identifier: string): string {
    return `auth:password-reset:otp:${hashValue(identifier)}`;
  }

  private buildResetTokenCacheKey(tokenHash: string): string {
    return `auth:password-reset:token:${tokenHash}`;
  }

  private buildActiveResetTokenKey(userId: string): string {
    return `auth:password-reset:token:active:${userId}`;
  }

  private extractAccessibleModules(roles: LoginRoleRecord[]): PermissionMatrix[] {
    const modulesByName = new Map<
      ModuleEnum,
      { module: ModuleEnum; actions: Set<CrudAction>; scope: PermissionScopeEnum }
    >();

    for (const role of roles) {
      for (const entry of role.permissionMatrix ?? []) {
        if (entry?.effect === PermissionEffectEnum.DENY) continue;
        const moduleName = entry?.module?.trim().toLowerCase() as ModuleEnum;
        if (!moduleName) continue;

        const actions = (entry.actions ?? [])
          .map((action) => action?.trim().toLowerCase())
          .filter((action): action is CrudAction => Boolean(action));
        if (actions.length === 0) continue;

        const existing = modulesByName.get(moduleName);
        if (!existing) {
          modulesByName.set(moduleName, {
            module: moduleName,
            actions: new Set(actions),
            scope: entry.scope,
          });
          continue;
        }

        for (const action of actions) {
          existing.actions.add(action);
        }

        if ((SCOPE_RANK[entry.scope] ?? 0) > (SCOPE_RANK[existing.scope] ?? 0)) {
          existing.scope = entry.scope;
        }
      }
    }

    return Array.from(modulesByName.values()).map((entry) => ({
      module: entry.module,
      actions: Array.from(entry.actions),
      scope: entry.scope,
    }));
  }

  private generateTokenId(): string {
    return randomBytes(12).toString('base64url');
  }

  private async passwordMatches(password: string, storedHash: string): Promise<boolean> {
    if (!storedHash.startsWith('scrypt$')) {
      return bcrypt.compare(password, storedHash);
    }

    try {
      const [, saltHex, expectedHex] = storedHash.split('$');
      const expected = Buffer.from(expectedHex, 'hex');
      const actual = await this.deriveScryptKey(
        password,
        Buffer.from(saltHex, 'hex'),
        expected.length,
      );
      return expected.length > 0 && timingSafeEqual(actual, expected);
    } catch {
      return false;
    }
  }

  private deriveScryptKey(
    password: string,
    salt: Buffer,
    keyLength: number,
  ): Promise<Buffer> {
    return new Promise((resolve, reject) => {
      scrypt(password, salt, keyLength, (error, derivedKey) => {
        if (error) {
          reject(error);
          return;
        }
        resolve(derivedKey);
      });
    });
  }
}
