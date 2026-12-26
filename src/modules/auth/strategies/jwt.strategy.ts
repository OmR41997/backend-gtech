import { UsersService } from '@module/users/users.service';
import { Injectable, UnauthorizedException } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { PassportStrategy } from '@nestjs/passport';
import type { Request } from 'express';
import { ExtractJwt, Strategy } from 'passport-jwt';
import { StatusEnum } from '@common/enums/status.enum';
import { AuthenticatedUser } from '@common/interfaces/authenticated.interface';
import { TokenRevocationService } from '../token-revocation.service';
import { TokenPayload } from '@common/types/token-payload.type';

@Injectable()
export class JwtStrategy extends PassportStrategy(Strategy, 'jwt') {
  constructor(
    configService: ConfigService,
    private readonly usersService: UsersService,
    private readonly tokenRevocationService: TokenRevocationService,
  ) {
    super({
      jwtFromRequest: ExtractJwt.fromAuthHeaderAsBearerToken(),
      ignoreExpiration: false,
      passReqToCallback: true,
      secretOrKey: configService.getOrThrow<string>('jwt.accessSecret'),
      algorithms: ['HS256'],
    });
  }

  async validate(
    request: Request,
    payload: TokenPayload,
  ): Promise<AuthenticatedUser> {
    if (typeof payload !== 'object' || payload === null) {
      throw new UnauthorizedException({
        code: 'ACCESS_TOKEN_INVALID',
        message: 'Access token payload is invalid',
      });
    }

    if (payload.tokenType !== 'access') {
      throw new UnauthorizedException({
        code: 'ACCESS_TOKEN_WRONG_TYPE',
        message: 'A refresh token cannot be used as an access token',
      });
    }

    if (typeof payload.sub !== 'string' || payload.sub.length === 0) {
      throw new UnauthorizedException({
        code: 'ACCESS_TOKEN_SUBJECT_MISSING',
        message: 'Access token is missing its subject identifier',
      });
    }

    const rawToken = ExtractJwt.fromAuthHeaderAsBearerToken()(request);
    if (!rawToken) {
      throw new UnauthorizedException({
        code: 'ACCESS_TOKEN_REQUIRED',
        message: 'A bearer access token is required',
      });
    }

    const isRevoked = await this.tokenRevocationService.isTokenRevoked(
      rawToken,
      {
        jti: payload.jti,
        sid: payload.sid,
      },
    );
    if (isRevoked) {
      throw new UnauthorizedException({
        code: 'ACCESS_TOKEN_REVOKED',
        message: 'Access token has been logged out or revoked',
      });
    }

    const user = await this.usersService.findById(payload.sub);
    if (user === null) {
      throw new UnauthorizedException({
        code: 'ACCESS_TOKEN_USER_NOT_FOUND',
        message: 'User for access token no longer exists',
      });
    }

    if (user.status !== StatusEnum.ACTIVE) {
      throw new UnauthorizedException({
        code: 'ACCESS_TOKEN_USER_INACTIVE',
        message: 'User account is inactive',
      });
    }

    let activeRoleId: string | undefined;
    let activeRoleCode: string | undefined;
    let activeOrganizationId: string | undefined;

    if (payload.activeRoleId) {
      const assignedRoleIds = (user.roleId ?? []).map((roleId) => roleId.toString());
      const matchedRole = assignedRoleIds.includes(payload.activeRoleId)
        ? await this.usersService.findActiveRoleById(payload.activeRoleId)
        : null;
      const userOrganizationId = (
        await this.usersService.findOrganizationIdByPartyId(user.partyId)
      )?.toString();
      if (
        !matchedRole ||
        (payload.organizationId && payload.organizationId !== userOrganizationId)
      ) {
        throw new UnauthorizedException({
          code: 'ACCESS_TOKEN_ROLE_REVOKED',
          message: 'Active role or organization membership is no longer valid',
        });
      }
      activeRoleId = matchedRole._id.toString();
      activeRoleCode = matchedRole.rolecode;
      activeOrganizationId = userOrganizationId;
    } else if (payload.organizationId) {
      const userOrganizationId = (
        await this.usersService.findOrganizationIdByPartyId(user.partyId)
      )?.toString();
      const orgMember = userOrganizationId === payload.organizationId;
      if (!orgMember) {
        throw new UnauthorizedException({
          code: 'ACCESS_TOKEN_ORG_REVOKED',
          message: 'Organization membership is no longer valid',
        });
      }
      activeOrganizationId = payload.organizationId;
    }

    return {
      id: user.id,
      email: user.email,
      status: user.status,
      partyId: user.partyId?.toString(),
      activeRoleId,
      activeRoleCode,
      activeOrganizationId,
      jti: payload.jti,
      sid: payload.sid,
      tokenExp: payload.exp,
    };
  }
}
