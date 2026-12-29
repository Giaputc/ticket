import type { OrgRole, RoleCode, UserStatus } from '@prisma/client';

/** Danh tính nạp từ DB mỗi request: identity + system roles + tổ chức + profile khách. */
export interface AuthUser {
  id: string;
  email: string;
  name: string;
  status: UserStatus;
  roles: RoleCode[];
  orgMemberships: Array<{ organizationId: string; role: OrgRole }>;
  customerId: string | null;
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
