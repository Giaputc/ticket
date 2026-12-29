import type { AuthUser, ValidatedRequest } from './auth.js';

declare global {
  namespace Express {
    interface Request {
      user?: AuthUser;
      validated: ValidatedRequest;
    }
  }
}

export {};
