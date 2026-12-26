import {
  CanActivate,
  ExecutionContext,
  ForbiddenException,
  Injectable,
  UnauthorizedException,
} from '@nestjs/common';
import { Reflector } from '@nestjs/core';

import {
  ACCESS_AUTHORIZATION_KEY,
  ACCESS_MODULE_KEY,
  HTTP_METHOD_TO_CRUD_ACTION,
} from '@common/constants/access-authorization.constant';
import { ModuleEnum } from '@common/enums/module.enum';
import { PermissionService } from '@module/roles/permission/permission.service';
import { AuthenticatedRequest } from '@common/interfaces/authenticated.interface';
import { CrudAction } from '@common/types/crud-action.type';

@Injectable()
export class AccessAuthorizationGuard implements CanActivate {
  constructor(
    private readonly reflector: Reflector,
    private readonly permissionService: PermissionService,
  ) { }

  async canActivate(context: ExecutionContext): Promise<boolean> {
    const request = context.switchToHttp().getRequest<AuthenticatedRequest>();
    const user = request.user;

    if (!user) {
      throw new UnauthorizedException('Authentication required.');
    }

    const module = this.reflector.getAllAndOverride<ModuleEnum>(
      ACCESS_MODULE_KEY,
      [context.getHandler(), context.getClass()],
    );

    if (!module) {
      throw new ForbiddenException('Authorization module not configured.');
    }

    const explicitAction = this.reflector.getAllAndOverride<CrudAction | null>(
      ACCESS_AUTHORIZATION_KEY,
      [context.getHandler(), context.getClass()],
    );

    const action = explicitAction ?? this.getActionFromMethod(request.method);

    if (!action) {
      throw new ForbiddenException('Unsupported authorization action.');
    }

    const headerOrgId = request.headers['x-organization-id'];
    const requestedOrganizationId =
      typeof headerOrgId === 'string' && headerOrgId.trim().length > 0
        ? headerOrgId.trim()
        : undefined;

    const resolved = await this.permissionService.resolveAccess({
      userId: request.user.id,
      module,
      action,
      activeRoleId: user.activeRoleId,
      activeOrganizationId: user.activeOrganizationId,
      requestedOrganizationId,
    });

    request.accessContext = {
      userId: user.id,
      partyId: user.partyId,
      organizationId: resolved.organizationId,
      role: resolved.role,
      permission: resolved.permission,
    };

    return true;
  }

  private getActionFromMethod(method: string): CrudAction | undefined {
    return HTTP_METHOD_TO_CRUD_ACTION[method.toUpperCase()];
  }
}
