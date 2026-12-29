import { createHash, randomUUID } from 'node:crypto';
import jwt, { type SignOptions } from 'jsonwebtoken';
import type { RoleCode } from '@prisma/client';
import { env } from '../../config/env.js';
import type { AccessTokenPayload, RefreshTokenPayload } from '../types/auth.js';

interface IssuedTokens {
  accessToken: string;
  refreshToken: string;
  jti: string;
  expiresAt: Date;
  expiresIn: number;
}

function signAccessToken(user: { id: string; roles: RoleCode[] }): string {
  const payload: AccessTokenPayload = { sub: user.id, roles: user.roles };
  return jwt.sign(payload, env.JWT_ACCESS_SECRET, {
    expiresIn: env.JWT_ACCESS_EXPIRES_IN as SignOptions['expiresIn'],
    issuer: 'layered-rest-api',
  });
}

function signRefreshToken(userId: string): { token: string; jti: string; expiresAt: Date } {
  const jti = randomUUID();
  const payload: RefreshTokenPayload = { sub: userId, jti };
  const token = jwt.sign(payload, env.JWT_REFRESH_SECRET, {
    expiresIn: env.JWT_REFRESH_EXPIRES_IN as SignOptions['expiresIn'],
    issuer: 'layered-rest-api',
  });
  const decoded = jwt.decode(token) as { exp: number };
  return { token, jti, expiresAt: new Date(decoded.exp * 1000) };
}

export function verifyAccessToken(token: string): AccessTokenPayload {
  const decoded = jwt.verify(token, env.JWT_ACCESS_SECRET, { issuer: 'layered-rest-api' });
  if (
    typeof decoded === 'string' ||
    typeof decoded.sub !== 'string' ||
    !Array.isArray(decoded.roles)
  ) {
    throw new jwt.JsonWebTokenError('Invalid access token payload');
  }
  return { sub: decoded.sub, roles: decoded.roles as RoleCode[] };
}

export function verifyRefreshToken(token: string): RefreshTokenPayload {
  const decoded = jwt.verify(token, env.JWT_REFRESH_SECRET, { issuer: 'layered-rest-api' });
  if (typeof decoded === 'string' || typeof decoded.sub !== 'string' || typeof decoded.jti !== 'string') {
    throw new jwt.JsonWebTokenError('Invalid refresh token payload');
  }
  return { sub: decoded.sub, jti: decoded.jti };
}

export function hashToken(token: string): string {
  return createHash('sha256').update(token).digest('hex');
}

function accessTokenExpiresInSeconds(): number {
  const token = signAccessToken({ id: 'probe', roles: ['CUSTOMER'] });
  const decoded = jwt.decode(token) as { exp: number; iat: number };
  return decoded.exp - decoded.iat;
}

export function issueTokenPair(user: { id: string; roles: RoleCode[] }): IssuedTokens {
  const { token, jti, expiresAt } = signRefreshToken(user.id);
  return {
    accessToken: signAccessToken(user),
    refreshToken: token,
    jti,
    expiresAt,
    expiresIn: accessTokenExpiresInSeconds(),
  };
}
