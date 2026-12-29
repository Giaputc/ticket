import type { RoleCode, UserStatus } from '@prisma/client';

export interface AuthUser {
  id: string;
  email: string;
  roles: RoleCode[];
  status: UserStatus;
}

export interface ValidatedRequest {
  body: unknown;
  query: unknown;
  params: unknown;
}

export interface AccessTokenPayload {
  sub: string;
  roles: RoleCode[];
}

export interface RefreshTokenPayload {
  sub: string;
  jti: string;
}
