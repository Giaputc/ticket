import type { RoleCode } from '@prisma/client';

export interface AuthUser {
  id: string;
  email: string;
  roles: RoleCode[];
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
