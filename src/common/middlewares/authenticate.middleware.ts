import type { RequestHandler } from 'express';
import { UnauthorizedError } from '../errors/AppError.js';
import { verifyAccessToken } from '../utils/token.js';
import { findPrincipalById } from '../../modules/users/user.service.js';

/** Xác thực Bearer JWT rồi nạp danh tính + 3 thực thể vai trò mới nhất từ DB. */
export const authenticate: RequestHandler = async (req, _res, next) => {
  try {
    const header = req.header('authorization');
    if (!header || !header.startsWith('Bearer ')) {
      throw new UnauthorizedError('Missing or invalid Authorization header');
    }

    const token = header.slice('Bearer '.length).trim();
    const payload = verifyAccessToken(token);

    // Luôn lấy role hiện tại từ users/user_roles thay vì tin payload trong JWT.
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
