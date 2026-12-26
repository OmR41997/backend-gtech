import { ContactTypeEnum } from "@module/parties/enums/party.enum";

export enum ResetTypeEnum {
    OTP = 'otp',
    TOKEN = 'token'
}

export enum RecieveTypeEnum {
    PHONE = ContactTypeEnum.PHONE,
    EMAIL = ContactTypeEnum.EMAIL
}