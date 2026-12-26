import { AuthenticatedRequest, AuthenticationFailure } from '@common/interfaces/authenticated.interface';
import { User } from '@module/users/schemas/user.schema';
import {
  ExecutionContext,
  HttpException,
  Injectable,
  UnauthorizedException,
} from '@nestjs/common';
import { AuthGuard } from '@nestjs/passport';

@Injectable()
export class JwtAuthGuard extends AuthGuard('jwt') {
  handleRequest<TUser = User>(
    err: unknown,
    user: TUser,
    info: unknown,
    context: ExecutionContext,
    _status?: unknown,
  ): TUser {
    const request = context.switchToHttp().getRequest<AuthenticatedRequest>();
    if (err !== null && err !== undefined) {
      if (err instanceof HttpException) {
        throw err;
      }

      if (isJwtVerificationError(err)) {
        throw this.createUnauthorizedException(
          this.getAuthenticationFailure(err, request),
        );
      }

      throw err;
    }

    if (isUser(user)) {
      return user;
    }

    throw this.createUnauthorizedException(
      this.getAuthenticationFailure(info, request),
    );
  }

  private getAuthenticationFailure(
    info: unknown,
    request: AuthenticatedRequest,
  ): AuthenticationFailure {
    const authorization = request.headers.authorization?.trim();
    if (authorization === undefined || authorization.length === 0) {
      return {
        code: 'ACCESS_TOKEN_REQUIRED',
        message: 'A bearer access token is required',
      };
    }

    const bearerMatch = /^Bearer(?:\s+(\S+))?$/i.exec(authorization);
    if (bearerMatch === null) {
      if (/^Bearer(?:\s|$)/i.test(authorization)) {
        return {
          code: 'ACCESS_TOKEN_MALFORMED',
          message: 'Authorization header must contain one Bearer token',
        };
      }

      return {
        code: 'BEARER_SCHEME_REQUIRED',
        message: 'Authorization header must use the Bearer scheme',
      };
    }

    if (bearerMatch[1] === undefined) {
      return {
        code: 'ACCESS_TOKEN_REQUIRED',
        message: 'Bearer access token is missing',
      };
    }

    if (info instanceof Error) {
      if (info.message === 'No auth token') {
        return {
          code: 'ACCESS_TOKEN_REQUIRED',
          message: 'Bearer access token is missing',
        };
      }

      if (info.name === 'TokenExpiredError') {
        const expiredAt =
          'expiredAt' in info && info.expiredAt instanceof Date
            ? info.expiredAt.toISOString()
            : undefined;
        return {
          code: 'ACCESS_TOKEN_EXPIRED',
          message: 'Access token has expired',
          ...(expiredAt === undefined ? {} : { details: { expiredAt } }),
        };
      }

      if (info.name === 'NotBeforeError') {
        return {
          code: 'ACCESS_TOKEN_NOT_ACTIVE',
          message: 'Access token is not active yet',
        };
      }

      if (info.name === 'JsonWebTokenError') {
        return this.getJsonWebTokenFailure(info.message);
      }
    }

    return {
      code: 'ACCESS_TOKEN_INVALID',
      message: 'Access token is invalid',
    };
  }

  private getJsonWebTokenFailure(message: string): AuthenticationFailure {
    if (message === 'invalid signature') {
      return {
        code: 'ACCESS_TOKEN_SIGNATURE_INVALID',
        message: 'Access token signature is invalid',
      };
    }

    if (
      message === 'jwt malformed' ||
      message === 'jwt must be a string' ||
      message === 'jwt must be provided' ||
      message === 'jwt signature is required' ||
      message === 'invalid token'
    ) {
      return {
        code: 'ACCESS_TOKEN_MALFORMED',
        message: 'Access token is malformed',
      };
    }

    if (message === 'invalid algorithm') {
      return {
        code: 'ACCESS_TOKEN_ALGORITHM_INVALID',
        message: 'Access token uses an unsupported signing algorithm',
      };
    }

    const claimErrors: Array<[string, string, string]> = [
      [
        'jwt audience invalid',
        'ACCESS_TOKEN_AUDIENCE_INVALID',
        'Access token audience is not accepted',
      ],
      [
        'jwt issuer invalid',
        'ACCESS_TOKEN_ISSUER_INVALID',
        'Access token issuer is not accepted',
      ],
      [
        'jwt subject invalid',
        'ACCESS_TOKEN_SUBJECT_INVALID',
        'Access token subject is not accepted',
      ],
      [
        'jwt id invalid',
        'ACCESS_TOKEN_ID_INVALID',
        'Access token identifier is not accepted',
      ],
      [
        'jwt nonce invalid',
        'ACCESS_TOKEN_NONCE_INVALID',
        'Access token nonce is not accepted',
      ],
    ];
    const claimError = claimErrors.find(([prefix]) =>
      message.startsWith(prefix),
    );
    if (claimError !== undefined) {
      return {
        code: claimError[1],
        message: claimError[2],
      };
    }

    return {
      code: 'ACCESS_TOKEN_INVALID',
      message: 'Access token could not be verified',
    };
  }

  private createUnauthorizedException(
    failure: AuthenticationFailure,
  ): UnauthorizedException {
    return new UnauthorizedException({
      statusCode: 401,
      error: 'Unauthorized',
      code: failure.code,
      message: failure.message,
      ...(failure.details === undefined ? {} : { details: failure.details }),
    });
  }
}

function isUser(value: unknown): value is User {
  if (typeof value !== 'object' || value === null) {
    return false;
  }

  return (
    'id' in value &&
    typeof value.id === 'string' &&
    'email' in value &&
    typeof value.email === 'string'
  );
}

function isJwtVerificationError(value: unknown): value is Error {
  return (
    value instanceof Error &&
    ['TokenExpiredError', 'NotBeforeError', 'JsonWebTokenError'].includes(
      value.name,
    )
  );
}
