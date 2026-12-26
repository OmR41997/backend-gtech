import { CrudAction } from '@common/types/crud-action.type';

export const ACCESS_AUTHORIZATION_KEY = 'access_authorization';
export const ACCESS_MODULE_KEY = 'access_module';

export const HTTP_METHOD_TO_CRUD_ACTION: Record<string, CrudAction> = {
  POST: 'create',
  GET: 'read',
  PUT: 'update',
  PATCH: 'update',
  DELETE: 'delete',
};
