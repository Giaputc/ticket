import { Router } from 'express';
import { authController } from './auth.controller.js';
import { loginSchema, refreshSchema, registerSchema } from './auth.dto.js';
import { authenticate } from './middlewares/authenticate.middleware.js';
import { validate } from '../../common/middlewares/validate.js';
import { userRepository } from '../users/index.js';

export const authRouter = Router();
const requireAuth = authenticate(userRepository);

authRouter.post('/register', validate({ body: registerSchema }), authController.register);
authRouter.post('/login', validate({ body: loginSchema }), authController.login);
authRouter.post('/refresh', validate({ body: refreshSchema }), authController.refresh);
authRouter.post('/logout', requireAuth, validate({ body: refreshSchema }), authController.logout);
authRouter.get('/me', requireAuth, authController.me);
