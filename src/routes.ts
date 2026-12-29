import { Router } from 'express';
import { sendSuccess } from './common/utils/response.js';
import { authRouter } from './modules/auth/index.js';
import { taskRouter } from './modules/tasks/index.js';
import { userRouter } from './modules/users/index.js';

export const apiRouter = Router();

apiRouter.get('/health', (_req, res) => {
  sendSuccess(res, { status: 'ok', uptime: process.uptime() });
});

apiRouter.use('/api/v1/auth', authRouter);
apiRouter.use('/api/v1/users', userRouter);
apiRouter.use('/api/v1/tasks', taskRouter);
