import { Router } from 'express';
import { authController } from './auth.controller.js';
import { loginSchema, refreshSchema, registerSchema } from './auth.dto.js';
import { authenticate } from '../../common/middlewares/authenticate.middleware.js';
import { validate } from '../../common/middlewares/validate.js';

export const authRouter = Router();

authRouter.post('/register', validate({ body: registerSchema }), authController.register);
authRouter.post('/login', validate({ body: loginSchema }), authController.login);
authRouter.post('/refresh', validate({ body: refreshSchema }), authController.refresh);
authRouter.post('/logout', authenticate, validate({ body: refreshSchema }), authController.logout);
authRouter.get('/me', authenticate, authController.me);
