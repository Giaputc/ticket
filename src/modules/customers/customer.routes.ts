import { Router } from 'express';
import { authenticate } from '../auth/guards/authenticate.guard.js';
import { validate } from '../../common/middlewares/validate.js';
import { customerController } from './customer.controller.js';
import { updateCustomerSchema } from './customer.dto.js';

export const customerRouter = Router();

customerRouter.use(authenticate);
customerRouter.get('/me', customerController.getMe);
customerRouter.patch('/me', validate({ body: updateCustomerSchema }), customerController.updateMe);
