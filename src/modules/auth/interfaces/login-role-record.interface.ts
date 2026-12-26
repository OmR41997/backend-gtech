import { PermissionMatrix } from '@module/roles/interfaces/role-permission.interface';
import { Types } from 'mongoose';

export interface LoginRoleRecord {
  _id: Types.ObjectId;
  rolecode: string;
  name: string;
  permissionMatrix?: PermissionMatrix[];
}
