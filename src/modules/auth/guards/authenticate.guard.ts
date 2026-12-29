import type { RequestHandler } from 'express';
import { UnauthorizedError } from '../../../common/errors/AppError.js';
import { verifyAccessToken } from '../../../common/utils/token.js';
import { findPrincipalById } from '../../users/user.service.js';

/** Xác thực Bearer JWT rồi nạp Identity + system roles + tổ chức + profile khách từ DB. */
export const authenticate: RequestHandler = async (req, _res, next) => {
  try {
    const header = req.header('authorization');
    if (!header || !header.startsWith('Bearer ')) {
      throw new UnauthorizedError('Missing or invalid Authorization header');
    }

    const token = header.slice('Bearer '.length).trim();
    const payload = verifyAccessToken(token);
    const principal = await findPrincipalById(payload.sub);
    if (!principal) {
      throw new UnauthorizedError('Account no longer exists');
    }
    if (principal.status !== 'ACTIVE') {
      throw new UnauthorizedError('Account is suspended');
    }

    req.user = principal;
    next();
  } catch (error) {
    next(error);
  }
};
