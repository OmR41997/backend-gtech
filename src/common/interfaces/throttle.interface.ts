import { ThrottleKeyBy, ThrottleProfile } from "@common/types/throttle.type";

export interface ThrottleSettings {
  limit: number;
  windowMs: number;
}

export interface ThrottleOptions {
  profile?: ThrottleProfile;
  limit?: number;
  windowMs?: number;
  keyBy?: ThrottleKeyBy;
  identifierField?: string;
}

export interface RequestCount {
  count: number;
  expiresAt: number;
}