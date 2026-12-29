import { Router } from 'express';
import { taskController } from './task.controller.js';
import {
  createTaskSchema,
  taskIdParamsSchema,
  taskListQuerySchema,
  updateTaskSchema,
} from './task.dto.js';
import { authenticate } from '../auth/middlewares/authenticate.middleware.js';
import { validate } from '../../common/middlewares/validate.js';
import { userRepository } from '../users/user.repository.js';

export const taskRouter = Router();

taskRouter.use(authenticate(userRepository));

taskRouter.get('/', validate({ query: taskListQuerySchema }), taskController.list);
taskRouter.get('/stats', taskController.stats);
taskRouter.post('/', validate({ body: createTaskSchema }), taskController.create);
taskRouter.get('/:id', validate({ params: taskIdParamsSchema }), taskController.getById);
taskRouter.patch(
  '/:id',
  validate({ params: taskIdParamsSchema, body: updateTaskSchema }),
  taskController.update,
);
taskRouter.delete('/:id', validate({ params: taskIdParamsSchema }), taskController.remove);
