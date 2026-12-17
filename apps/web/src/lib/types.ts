export type UserRole = 'ADMIN' | 'USER';

export type AuthUser = {
  id: string;
  email: string;
  name: string;
  role: UserRole;
  createdAt?: string;
};

export type UserOption = {
  id: string;
  name: string;
};

export type TaskStatus = 'TODO' | 'IN_PROGRESS' | 'DONE';
export type TaskPriority = 'LOW' | 'MEDIUM' | 'HIGH';

export type TaskItem = {
  id: string;
  title: string;
  description: string;
  status: TaskStatus;
  priority: TaskPriority;
  dueDate: string | null;
  creatorId: string;
  assigneeId: string | null;
  creator: {
    id: string;
    name: string;
  };
  assignee: {
    id: string;
    name: string;
  } | null;
  createdAt: string;
  updatedAt: string;
  _count: {
    comments: number;
  };
};

export type TaskStatusCounts = {
  all: number;
  TODO: number;
  IN_PROGRESS: number;
  DONE: number;
};

export type PaginatedResponse<T> = {
  items: T[];
  page: number;
  limit: number;
  total: number;
  totalPages: number;
  statusCounts?: TaskStatusCounts;
};

export type TaskComment = {
  id: string;
  taskId: string;
  authorId: string;
  body: string;
  author: {
    id: string;
    name: string;
  };
  createdAt: string;
  updatedAt: string;
};

export const ALLOWED_EVENT_NAMES = [
  'page_view',
  'login',
  'logout',
  'register',
  'task_created',
  'task_updated',
  'task_status_changed',
  'task_deleted',
  'comment_added',
  'search_performed',
  'filter_applied',
] as const;

export type EventName = (typeof ALLOWED_EVENT_NAMES)[number];

export type EventRecord = {
  _id: string;
  eventId: string;
  name: EventName;
  userId: string | null;
  anonymousId: string;
  sessionId: string;
  url: string;
  properties: Record<string, unknown>;
  clientTs: string;
  receivedAt: string;
  userAgent: string;
};

export type EventStatsResponse = {
  total: number;
  byName: Array<{ name: string; count: number }>;
  byDay: Array<{ date: string; count: number }>;
  uniqueUsers: number;
  uniqueSessions: number;
};
