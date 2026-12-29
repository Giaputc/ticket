import type { RequestHandler } from 'express';
import { UnauthorizedError } from '../../../common/errors/AppError.js';
import type { UserRepository } from '../../users/index.js';
import { verifyAccessToken } from '../../../common/utils/token.js';

export function authenticate(userRepository: UserRepository): RequestHandler {
  return async (req, _res, next) => {
    try {
      const header = req.header('authorization');
      if (!header || !header.startsWith('Bearer ')) {
        throw new UnauthorizedError('Missing or invalid Authorization header');
      }

      const token = header.slice('Bearer '.length).trim();
      const payload = verifyAccessToken(token);

      const user = await userRepository.findById(payload.sub);
      if (!user) {
        throw new UnauthorizedError('Account no longer exists');
      }

      // Luôn lấy role mới nhất từ DB thay vì tin role trong JWT.
      req.user = { id: user.id, email: user.email, role: user.role };
      next();
    } catch (error) {
      next(error);
    }
  };
}
