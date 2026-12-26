import type { Request } from 'express';
import { StatusEnum } from '@common/enums/status.enum';
import { PermissionMatrix } from '@module/roles/interfaces/role-permission.interface';

// Used Response Format Interface used for Interceptors
export interface AuthUserResponse {
    id: string;
    name: string;
    email: string;
    role?: string;
    organization?: string;
    avatar: string;
    status: StatusEnum;
    permission?: PermissionMatrix[];
}

export interface AuthenticationFailure {
    code: string;
    message: string;
    details?: Record<string, string>;
}

// AuthService, 
export interface AuthenticatedUser {
    id: string;
    email: string;
    status: StatusEnum;
    partyId?: string;
    activeRoleId?: string;
    activeRoleCode?: string;
    activeOrganizationId?: string;
    jti?: string;
    sid?: string;
    tokenExp?: number;
}

export interface AccessContext {
    userId: string;
    partyId?: string;
    organizationId?: string;
    role: {
        id: string;
        code: string;
        name: string;
    };
    permission: PermissionMatrix;
}

export interface AuthenticatedRequest extends Request {
    user: AuthenticatedUser
    accessContext?: AccessContext;
}
