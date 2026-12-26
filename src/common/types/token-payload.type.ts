import { AccessTokenPayload, RefreshTokenPayload } from "@common/interfaces/token-payload.interface";

export type TokenPayload = AccessTokenPayload | RefreshTokenPayload;