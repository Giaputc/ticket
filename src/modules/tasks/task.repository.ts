import { Prisma, type Task, type TaskStatus } from '@prisma/client';
import { prisma } from '../../config/prisma.js';

export interface TaskListFilters {
  ownerId?: string;
  status?: TaskStatus;
  q?: string;
  page: number;
  limit: number;
}

export interface TaskStatusStat {
  status: TaskStatus;
  count: number;
}

const taskSelect = {
  id: true,
  title: true,
  description: true,
  status: true,
  ownerId: true,
  createdAt: true,
  updatedAt: true,
} satisfies Prisma.TaskSelect;

/** Bộ lọc dùng chung cho truy vấn Prisma và SQL thuần. */
function buildRawWhere(filters: TaskListFilters): Prisma.Sql {
  const conditions: Prisma.Sql[] = [];

  if (filters.ownerId) {
    conditions.push(Prisma.sql`t.owner_id = ${filters.ownerId}::uuid`);
  }
  if (filters.status) {
    conditions.push(Prisma.sql`t.status::text = ${filters.status}`);
  }
  if (filters.q) {
    const pattern = `%${filters.q}%`;
    conditions.push(Prisma.sql`(t.title ILIKE ${pattern} OR t.description ILIKE ${pattern})`);
  }

  return conditions.length > 0 ? Prisma.sql`WHERE ${Prisma.join(conditions, ' AND ')}` : Prisma.empty;
}

export class TaskRepository {
  /** CRUD chuẩn qua Prisma (type-safe). */
  create(data: Prisma.TaskCreateInput): Promise<Task> {
    return prisma.task.create({ data });
  }

  findById(id: string): Promise<Task | null> {
    return prisma.task.findUnique({ where: { id } });
  }

  update(id: string, data: Prisma.TaskUpdateInput): Promise<Task> {
    return prisma.task.update({ where: { id }, data });
  }

  delete(id: string): Promise<Task> {
    return prisma.task.delete({ where: { id } });
  }

  /** Danh sách có bộ lọc bằng Prisma. */
  async findMany(filters: TaskListFilters): Promise<{ items: Task[]; total: number }> {
    const where: Prisma.TaskWhereInput = {
      ...(filters.ownerId ? { ownerId: filters.ownerId } : {}),
      ...(filters.status ? { status: filters.status } : {}),
      ...(filters.q
        ? {
            OR: [
              { title: { contains: filters.q, mode: 'insensitive' } },
              { description: { contains: filters.q, mode: 'insensitive' } },
            ],
          }
        : {}),
    };

    const [items, total] = await Promise.all([
      prisma.task.findMany({
        where,
        select: taskSelect,
        orderBy: { createdAt: 'desc' },
        skip: (filters.page - 1) * filters.limit,
        take: filters.limit,
      }),
      prisma.task.count({ where }),
    ]);

    return { items, total };
  }

  /** Ví dụ SQL thuần: tìm kiếm full-text đơn giản với ILIKE + phân trang, tham số hoá an toàn. */
  async searchWithRawSql(filters: TaskListFilters): Promise<{ items: Task[]; total: number }> {
    const where = buildRawWhere(filters);
    const offset = (filters.page - 1) * filters.limit;

    const [items, totals] = await Promise.all([
      prisma.$queryRaw<Task[]>`
        SELECT t.id, t.title, t.description, t.status,
               t.owner_id AS "ownerId", t.created_at AS "createdAt", t.updated_at AS "updatedAt"
        FROM tasks t
        ${where}
        ORDER BY t.created_at DESC
        LIMIT ${filters.limit} OFFSET ${offset}
      `,
      prisma.$queryRaw<Array<{ total: number }>>`
        SELECT COUNT(*)::int AS total
        FROM tasks t
        ${where}
      `,
    ]);

    return { items, total: totals[0]?.total ?? 0 };
  }

  /** Ví dụ SQL thuần: aggregate GROUP BY status (tuỳ chọn giới hạn theo owner). */
  findStatsWithRawSql(ownerId?: string): Promise<TaskStatusStat[]> {
    const where = ownerId ? Prisma.sql`WHERE owner_id = ${ownerId}::uuid` : Prisma.empty;
    return prisma.$queryRaw<TaskStatusStat[]>`
      SELECT status, COUNT(*)::int AS count
      FROM tasks
      ${where}
      GROUP BY status
      ORDER BY status
    `;
  }
}

export const taskRepository = new TaskRepository();
