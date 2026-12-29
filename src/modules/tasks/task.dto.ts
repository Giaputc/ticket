import { TaskStatus } from '@prisma/client';
import type { Task } from '@prisma/client';
import { z } from 'zod';

const taskStatusSchema = z.nativeEnum(TaskStatus);

export const taskIdParamsSchema = z.object({
  id: z.string().uuid(),
});

export const createTaskSchema = z.object({
  title: z.string().trim().min(1).max(200),
  description: z.string().trim().max(2000).nullish(),
  status: taskStatusSchema.optional(),
});

export const updateTaskSchema = createTaskSchema.partial().refine((data) => Object.keys(data).length > 0, {
  message: 'At least one field must be provided',
});

export const taskListQuerySchema = z.object({
  page: z.coerce.number().int().min(1).default(1),
  limit: z.coerce.number().int().min(1).max(100).default(20),
  status: taskStatusSchema.optional(),
  q: z.string().trim().max(100).optional(),
});

export type TaskIdParams = z.infer<typeof taskIdParamsSchema>;
export type CreateTaskInput = z.infer<typeof createTaskSchema>;
export type UpdateTaskInput = z.infer<typeof updateTaskSchema>;
export type TaskListQuery = z.infer<typeof taskListQuerySchema>;

export interface TaskResponseDTO {
  id: string;
  title: string;
  description: string | null;
  status: TaskStatus;
  ownerId: string;
  createdAt: Date;
  updatedAt: Date;
}

export function toTaskResponse(task: Task): TaskResponseDTO {
  return {
    id: task.id,
    title: task.title,
    description: task.description,
    status: task.status,
    ownerId: task.ownerId,
    createdAt: task.createdAt,
    updatedAt: task.updatedAt,
  };
}
