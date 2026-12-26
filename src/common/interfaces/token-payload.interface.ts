import { RevokedTokenKindEnum } from '@module/auth/enums/revoked-token.enum';

export interface AccessTokenPayload {
  sub: string;
  activeRoleId?: string;
  activeRoleCode?: string;
  organizationId?: string;
  tokenType: 'access';
  jti?: string;
  sid?: string;
  exp?: number;
  iat?: number;
  nbf?: number;
}

export interface RefreshTokenPayload {
  sub: string;
  activeRoleId?: string;
  activeRoleCode?: string;
  organizationId?: string;
  tokenType: 'refresh';
  jti?: string;
  sid?: string;
  exp?: number;
  iat?: number;
  nbf?: number;
}

export interface RevokeTokenOptions {
  userId?: string;
  kind?: RevokedTokenKindEnum;
  jti?: string;
  sid?: string;
  exp?: number;
  /**
   * When false, only the specific token hash/jti is revoked without invalidating
   * the shared session id (useful for refresh token rotation). Defaults to true.
   */
  revokeSession?: boolean;
}

export interface TokenRevocationClaims {
  jti?: string;
  sid?: string;
}

export interface RevocationEntry {
  key: string;
  kind: RevokedTokenKindEnum;
  userId?: string;
  jti?: string;
  sid?: string;
  expiresAt?: Date;
}