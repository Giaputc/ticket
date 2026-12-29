import type { Request } from 'express';
import { UnauthorizedError } from '../errors/AppError.js';
import type { AuthUser } from '../types/auth.js';

export function getActor(req: Request): AuthUser {
  if (!req.user) {
    throw new UnauthorizedError();
  }
  return req.user;
}
