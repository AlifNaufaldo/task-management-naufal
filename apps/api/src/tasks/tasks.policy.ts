import type { AuthenticatedUser } from '../auth/auth.types.js';
import type { Prisma } from '../generated/prisma/client.js';
import {
  Role,
  type TaskPriority,
  type TaskStatus,
} from '../generated/prisma/enums.js';

export const ALLOWED_TASK_SORT_FIELDS = [
  'createdAt',
  'updatedAt',
  'dueDate',
  'priority',
  'status',
  'title',
] as const;

export type TaskSortField = (typeof ALLOWED_TASK_SORT_FIELDS)[number];
export type SortDirection = 'asc' | 'desc';

export type TaskOwnershipSnapshot = {
  creatorId: string;
  assigneeId: string | null;
};

export type TaskUpdateCapability =
  | { kind: 'full' }
  | { kind: 'status_only' }
  | { kind: 'forbidden'; reason: string };

export type TaskPatchFields = {
  title?: string;
  description?: string;
  status?: TaskStatus;
  priority?: TaskPriority;
  dueDate?: string | null;
  assigneeId?: string | null;
};

export const TASK_HYDRATED_SELECT = {
  id: true,
  title: true,
  description: true,
  status: true,
  priority: true,
  dueDate: true,
  creatorId: true,
  assigneeId: true,
  creator: {
    select: {
      id: true,
      name: true,
    },
  },
  assignee: {
    select: {
      id: true,
      name: true,
    },
  },
  createdAt: true,
  updatedAt: true,
  _count: {
    select: {
      comments: true,
    },
  },
} as const satisfies Prisma.TaskSelect;

export function buildTaskVisibilityWhere(
  user: AuthenticatedUser,
): Prisma.TaskWhereInput {
  if (user.role === Role.ADMIN) {
    return {};
  }
  return {
    OR: [{ creatorId: user.id }, { assigneeId: user.id }],
  };
}

export function canViewTask(
  user: AuthenticatedUser,
  task: TaskOwnershipSnapshot,
): boolean {
  if (user.role === Role.ADMIN) {
    return true;
  }
  return task.creatorId === user.id || task.assigneeId === user.id;
}

export function resolveTaskUpdateCapability(
  user: AuthenticatedUser,
  task: TaskOwnershipSnapshot,
  patch: TaskPatchFields,
): TaskUpdateCapability {
  if (user.role === Role.ADMIN || task.creatorId === user.id) {
    return { kind: 'full' };
  }

  if (task.assigneeId === user.id) {
    const hasNonStatusField =
      patch.title !== undefined ||
      patch.description !== undefined ||
      patch.priority !== undefined ||
      patch.dueDate !== undefined ||
      patch.assigneeId !== undefined;

    if (hasNonStatusField) {
      return {
        kind: 'forbidden',
        reason: 'Assignees can only update task status',
      };
    }

    return { kind: 'status_only' };
  }

  return {
    kind: 'forbidden',
    reason: 'You do not have permission to update this task',
  };
}

export function canDeleteTask(
  user: AuthenticatedUser,
  task: TaskOwnershipSnapshot,
): boolean {
  return user.role === Role.ADMIN || task.creatorId === user.id;
}

export function composeTaskListWhere(params: {
  user: AuthenticatedUser;
  status?: TaskStatus;
  priority?: TaskPriority;
  assigneeId?: string;
  q?: string;
}): Prisma.TaskWhereInput {
  const visibilityWhere = buildTaskVisibilityWhere(params.user);

  const filterWhere: Prisma.TaskWhereInput = {};
  if (params.status) {
    filterWhere.status = params.status;
  }
  if (params.priority) {
    filterWhere.priority = params.priority;
  }
  if (params.assigneeId !== undefined) {
    filterWhere.assigneeId =
      params.assigneeId === 'unassigned' ? null : params.assigneeId;
  }

  const trimmedQuery = params.q?.trim() ?? '';
  const searchWhere: Prisma.TaskWhereInput =
    trimmedQuery.length > 0
      ? {
          OR: [
            { title: { contains: trimmedQuery, mode: 'insensitive' } },
            { description: { contains: trimmedQuery, mode: 'insensitive' } },
          ],
        }
      : {};

  return {
    AND: [visibilityWhere, filterWhere, searchWhere],
  };
}

export function parseTaskSort(
  rawSort?: string,
): { field: TaskSortField; direction: SortDirection } | null {
  if (!rawSort || rawSort.trim().length === 0) {
    return { field: 'createdAt', direction: 'desc' };
  }

  const parts = rawSort.split(':');
  if (parts.length !== 2) {
    return null;
  }

  const [rawField, rawDir] = parts;
  const isAllowedField = (ALLOWED_TASK_SORT_FIELDS as readonly string[]).includes(
    rawField,
  );
  const isAllowedDir = rawDir === 'asc' || rawDir === 'desc';

  if (!isAllowedField || !isAllowedDir) {
    return null;
  }

  return {
    field: rawField as TaskSortField,
    direction: rawDir,
  };
}
