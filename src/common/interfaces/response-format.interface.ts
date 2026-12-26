import { AuthUserResponse } from "./authenticated.interface";

export interface ResponseEnvelope<T> {
  data: T;
  meta?: MetaResponse | null;
}

export interface AuthResponse<T = AuthUserResponse> {
  status: number;
  success: boolean;
  message: string;
  user: T;
  token: {
    access: string;
    refresh: string;
  };
  timestamp: string;
}

export interface MetaResponse extends Record<string, unknown> {
  page: number;
  limit: number;
  total: number;
  totalPages: number;
  hasNextPage: boolean;
  hasPrevPage: boolean;
}

export interface ResponseFormat<T> {
  status: number;
  success: boolean;
  message: string;
  data: T;
  meta?: MetaResponse | null;
  timestamp: string;
}

export interface ArrayResponseFormat<T extends readonly unknown[]>
  extends Omit<ResponseFormat<T>, 'meta'> {
  meta: MetaResponse;
}

export interface ObjectResponseFormat<T> extends Omit<ResponseFormat<T>, 'meta'> {
  meta?: never;
}

export interface ErrorResponseFormat {
  status: number;
  success: boolean;
  error: {
    code: string;
    message: string;
  };
  timestamp: string;
}

export type SmartResponseFormat<T> =
  | AuthResponse
  | ErrorResponseFormat
  | (T extends readonly unknown[]
    ? ArrayResponseFormat<T>
    : ObjectResponseFormat<T>);