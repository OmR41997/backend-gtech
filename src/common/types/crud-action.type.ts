import { CRUD_ACTIONS } from '@common/constants/crud-action.constant';

export type CrudAction = (typeof CRUD_ACTIONS)[number];