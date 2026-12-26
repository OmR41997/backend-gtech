import { ContactTypeEnum } from '@module/parties/enums/party.enum';
import { RecieveTypeEnum } from '../enums/reset.enum';

export const AUTH_COOKIE_NAMES = [
  'accessToken',
  'refreshToken',
  'access_token',
  'refresh_token',
  'token',
  'sid',
] as const;

export const RECEIVE_MEDIUM_TO_CONTACT_TYPE: Record<
  RecieveTypeEnum,
  ContactTypeEnum
> = {
  [RecieveTypeEnum.EMAIL]: ContactTypeEnum.EMAIL,
  [RecieveTypeEnum.PHONE]: ContactTypeEnum.PHONE,
};
