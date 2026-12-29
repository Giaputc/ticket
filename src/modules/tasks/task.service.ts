import type { AuthUser } from '../../common/types/auth.js';
import {
  toTaskResponse,
  type CreateTaskInput,
  type TaskListQuery,
  type TaskResponseDTO,
  type UpdateTaskInput,
} from './task.dto.js';
import { ForbiddenError, NotFoundError } from '../../common/errors/AppError.js';
import { taskRepository, type TaskRepository, type TaskStatusStat } from './task.repository.js';

export interface PaginatedTasks {
  items: TaskResponseDTO[];
  total: number;
  page: number;
  limit: number;
}

export class TaskService {
  constructor(private readonly tasks: TaskRepository) {}

  async create(input: CreateTaskInput, actor: AuthUser): Promise<TaskResponseDTO> {
    const task = await this.tasks.create({
      title: input.title,
      description: input.description ?? null,
      status: input.status,
      owner: { connect: { id: actor.id } },
    });
    return toTaskResponse(task);
  }

  async list(query: TaskListQuery, actor: AuthUser): Promise<PaginatedTasks> {
    const filters = {
      ownerId: actor.role === 'ADMIN' ? undefined : actor.id,
      status: query.status,
      q: query.q,
      page: query.page,
      limit: query.limit,
    };

    // Khi có từ khoá tìm kiếm, dùng SQL thuần (ILIKE); ngược lại dùng Prisma.
    const { items, total } = query.q
      ? await this.tasks.searchWithRawSql(filters)
      : await this.tasks.findMany(filters);

    return {
      items: items.map(toTaskResponse),
      total,
      page: query.page,
      limit: query.limit,
    };
  }

  async getById(id: string, actor: AuthUser): Promise<TaskResponseDTO> {
    const task = await this.tasks.findById(id);
    if (!task) {
      throw new NotFoundError('Task not found');
    }
    this.assertCanAccess(task.ownerId, actor);
    return toTaskResponse(task);
  }

  async update(id: string, input: UpdateTaskInput, actor: AuthUser): Promise<TaskResponseDTO> {
    const task = await this.tasks.findById(id);
    if (!task) {
      throw new NotFoundError('Task not found');
    }
    this.assertCanAccess(task.ownerId, actor);

    const updated = await this.tasks.update(id, {
      ...(input.title !== undefined ? { title: input.title } : {}),
      ...(input.description !== undefined ? { description: input.description } : {}),
      ...(input.status !== undefined ? { status: input.status } : {}),
    });
    return toTaskResponse(updated);
  }

  async remove(id: string, actor: AuthUser): Promise<TaskResponseDTO> {
    const task = await this.tasks.findById(id);
    if (!task) {
      throw new NotFoundError('Task not found');
    }
    this.assertCanAccess(task.ownerId, actor);
    return toTaskResponse(await this.tasks.delete(id));
  }

  /** Thống kê theo trạng thái — ví dụ aggregate SQL thuần (GROUP BY). */
  async getStats(actor: AuthUser): Promise<TaskStatusStat[]> {
    return this.tasks.findStatsWithRawSql(actor.role === 'ADMIN' ? undefined : actor.id);
  }

  private assertCanAccess(ownerId: string, actor: AuthUser): void {
    if (actor.role !== 'ADMIN' && ownerId !== actor.id) {
      throw new ForbiddenError('You can only access your own tasks');
    }
  }
}

export const taskService = new TaskService(taskRepository);
