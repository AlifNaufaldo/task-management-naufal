import {
  BadRequestException,
  ForbiddenException,
  Injectable,
  NotFoundException,
} from '@nestjs/common';
import type { AuthenticatedUser } from '../auth/auth.types.js';
import { PrismaService } from '../database/prisma.service.js';
import type { Prisma } from '../generated/prisma/client.js';
import { TaskPriority, TaskStatus } from '../generated/prisma/enums.js';
import type {
  CreateTaskDto,
  ListTasksQueryDto,
  UpdateTaskDto,
} from './dto/tasks.dto.js';
import {
  ALLOWED_TASK_SORT_FIELDS,
  canDeleteTask,
  canViewTask,
  composeTaskListWhere,
  parseTaskSort,
  resolveTaskUpdateCapability,
  TASK_HYDRATED_SELECT,
} from './tasks.policy.js';

@Injectable()
export class TasksService {
  constructor(private readonly prisma: PrismaService) {}

  async list(user: AuthenticatedUser, query: ListTasksQueryDto) {
    const page = query.page ?? 1;
    const limit = query.limit ?? 10;
    const parsedSort = parseTaskSort(query.sort);

    if (!parsedSort) {
      throw new BadRequestException(
        `Invalid sort parameter. Expected field:asc|desc where field is one of: ${ALLOWED_TASK_SORT_FIELDS.join(', ')}`,
      );
    }

    const where = composeTaskListWhere({
      user,
      status: query.status,
      priority: query.priority,
      assigneeId: query.assigneeId,
      q: query.q,
    });

    const summaryWhere = composeTaskListWhere({
      user,
      priority: query.priority,
      assigneeId: query.assigneeId,
      q: query.q,
    });

    const skip = (page - 1) * limit;
    const orderBy: Prisma.TaskOrderByWithRelationInput = {
      [parsedSort.field]: parsedSort.direction,
    };

    const [items, total, groupedCounts] = await Promise.all([
      this.prisma.task.findMany({
        where,
        orderBy,
        skip,
        take: limit,
        select: TASK_HYDRATED_SELECT,
      }),
      this.prisma.task.count({ where }),
      this.prisma.task.groupBy({
        by: ['status'],
        where: summaryWhere,
        _count: { _all: true },
      }),
    ]);

    const statusCounts = {
      all: 0,
      TODO: 0,
      IN_PROGRESS: 0,
      DONE: 0,
    };

    for (const row of groupedCounts) {
      statusCounts[row.status] = row._count._all;
      statusCounts.all += row._count._all;
    }

    return {
      items,
      page,
      limit,
      total,
      totalPages: Math.max(1, Math.ceil(total / limit)),
      statusCounts,
    };
  }

  async create(user: AuthenticatedUser, dto: CreateTaskDto) {
    if (dto.assigneeId) {
      await this.assertAssigneeExists(dto.assigneeId);
    }

    return this.prisma.task.create({
      data: {
        title: dto.title,
        description: dto.description ?? '',
        status: dto.status ?? TaskStatus.TODO,
        priority: dto.priority ?? TaskPriority.MEDIUM,
        dueDate: dto.dueDate ? new Date(dto.dueDate) : null,
        creatorId: user.id,
        assigneeId: dto.assigneeId ?? null,
      },
      select: TASK_HYDRATED_SELECT,
    });
  }

  async getById(user: AuthenticatedUser, id: string) {
    const task = await this.prisma.task.findUnique({
      where: { id },
      select: TASK_HYDRATED_SELECT,
    });

    if (!task) {
      throw new NotFoundException('Task not found');
    }

    if (!canViewTask(user, task)) {
      throw new ForbiddenException('You do not have access to this task');
    }

    return task;
  }

  async assertTaskVisible(user: AuthenticatedUser, taskId: string): Promise<void> {
    const task = await this.prisma.task.findUnique({
      where: { id: taskId },
      select: { id: true, creatorId: true, assigneeId: true },
    });

    if (!task) {
      throw new NotFoundException('Task not found');
    }

    if (!canViewTask(user, task)) {
      throw new ForbiddenException('You do not have access to this task');
    }
  }

  async update(user: AuthenticatedUser, id: string, dto: UpdateTaskDto) {
    const existing = await this.prisma.task.findUnique({
      where: { id },
      select: { id: true, creatorId: true, assigneeId: true },
    });

    if (!existing) {
      throw new NotFoundException('Task not found');
    }

    if (!canViewTask(user, existing)) {
      throw new ForbiddenException('You do not have access to this task');
    }

    const capability = resolveTaskUpdateCapability(user, existing, dto);
    if (capability.kind === 'forbidden') {
      throw new ForbiddenException(capability.reason);
    }

    const data: Prisma.TaskUncheckedUpdateInput = {};

    if (capability.kind === 'status_only') {
      if (dto.status !== undefined) {
        data.status = dto.status;
      }
    } else {
      if (dto.title !== undefined) {
        data.title = dto.title;
      }
      if (dto.description !== undefined) {
        data.description = dto.description;
      }
      if (dto.status !== undefined) {
        data.status = dto.status;
      }
      if (dto.priority !== undefined) {
        data.priority = dto.priority;
      }
      if (dto.dueDate !== undefined) {
        data.dueDate = dto.dueDate === null ? null : new Date(dto.dueDate);
      }
      if (dto.assigneeId !== undefined) {
        if (dto.assigneeId !== null) {
          await this.assertAssigneeExists(dto.assigneeId);
        }
        data.assigneeId = dto.assigneeId;
      }
    }

    return this.prisma.task.update({
      where: { id },
      data,
      select: TASK_HYDRATED_SELECT,
    });
  }

  async remove(user: AuthenticatedUser, id: string) {
    const existing = await this.prisma.task.findUnique({
      where: { id },
      select: { id: true, creatorId: true, assigneeId: true },
    });

    if (!existing) {
      throw new NotFoundException('Task not found');
    }

    if (!canDeleteTask(user, existing)) {
      throw new ForbiddenException('Only the task creator or an admin can delete this task');
    }

    await this.prisma.task.delete({ where: { id } });
    return { deleted: true, id };
  }

  private async assertAssigneeExists(assigneeId: string): Promise<void> {
    const found = await this.prisma.user.findUnique({
      where: { id: assigneeId },
      select: { id: true },
    });
    if (!found) {
      throw new BadRequestException('Assignee user does not exist');
    }
  }
}
