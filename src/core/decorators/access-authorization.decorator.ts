import { applyDecorators, SetMetadata, UseGuards } from '@nestjs/common';
import { ApiBearerAuth } from '@nestjs/swagger';

import {
  ACCESS_AUTHORIZATION_KEY,
  ACCESS_MODULE_KEY,
} from '@common/constants/access-authorization.constant';
import { ModuleEnum } from '@common/enums/module.enum';
import { CrudAction } from '@common/types/crud-action.type';
import { JwtAuthGuard } from '@module/auth/guards/jwt-auth.guard';
import { AccessAuthorizationGuard } from '../guards/access-authorization.guard';

export function AuthenticatedOnly() {
  return applyDecorators(ApiBearerAuth('JWT-auth'), UseGuards(JwtAuthGuard));
}

export function AccessAuthorization(module: ModuleEnum, action?: CrudAction) {
  return applyDecorators(
    ApiBearerAuth('JWT-auth'),
    UseGuards(JwtAuthGuard, AccessAuthorizationGuard),
    SetMetadata(ACCESS_MODULE_KEY, module),
    SetMetadata(ACCESS_AUTHORIZATION_KEY, action ?? null),
  );
}
