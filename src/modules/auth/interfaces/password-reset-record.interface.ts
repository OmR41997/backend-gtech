import { RecieveTypeEnum, ResetTypeEnum } from "../enums/reset.enum";

export interface PasswordResetRecord {
    userId: string;
    type: ResetTypeEnum;
    medium: RecieveTypeEnum;
    identifier: string;
    codeHash: string;
    attempts: number;
    expiresAt: string;
}