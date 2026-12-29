import { Router } from 'express';
import { sendSuccess } from './common/utils/response.js';
import { authRouter } from './modules/auth/index.js';
import { customerRouter } from './modules/customers/index.js';
import { adminEventRouter, eventRouter } from './modules/events/index.js';
import { organizationRouter } from './modules/organizations/index.js';
import { adminUserRouter, userRouter } from './modules/users/index.js';

export const apiRouter = Router();

apiRouter.get('/health', (_req, res) => {
  sendSuccess(res, { status: 'ok', uptime: process.uptime() });
});

apiRouter.use('/api/v1/auth', authRouter);
apiRouter.use('/api/v1/users', userRouter);
apiRouter.use('/api/v1/admin/users', adminUserRouter);
apiRouter.use('/api/v1/organizations', organizationRouter);
apiRouter.use('/api/v1/customers', customerRouter);
apiRouter.use('/api/v1/events', eventRouter);
apiRouter.use('/api/v1/admin/events', adminEventRouter);
