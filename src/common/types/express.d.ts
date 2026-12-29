import type { OrgMemberEntity } from '../../modules/organizations/org-member.entity.js';
import type { AuthUser, ValidatedRequest } from './auth.js';

declare global {
  namespace Express {
    interface Request {
      user?: AuthUser;
      orgMember?: OrgMemberEntity;
      validated: ValidatedRequest;
    }
  }
}

export {};
