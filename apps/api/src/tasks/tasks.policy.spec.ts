import { describe, expect, it } from 'vitest';
import { Role, TaskPriority, TaskStatus } from '../generated/prisma/enums.js';
import {
  canDeleteTask,
  canViewTask,
  composeTaskListWhere,
  parseTaskSort,
  resolveTaskUpdateCapability,
} from './tasks.policy.js';

describe('TasksPolicy domain invariants', () => {
  const admin = { id: 'admin-1', email: 'a@x.com', name: 'Admin', role: Role.ADMIN };
  const alice = { id: 'alice-1', email: 'al@x.com', name: 'Alice', role: Role.USER };
  const bob = { id: 'bob-1', email: 'b@x.com', name: 'Bob', role: Role.USER };
  const charlie = { id: 'charlie-1', email: 'c@x.com', name: 'Charlie', role: Role.USER };

  const aliceTaskAssignedToBob = { creatorId: alice.id, assigneeId: bob.id };

  it('composes AND clauses so USER RBAC OR never collides with search OR', () => {
    const where = composeTaskListWhere({
      user: alice,
      status: TaskStatus.IN_PROGRESS,
      priority: TaskPriority.HIGH,
      q: '  authentication ',
    });

    expect(where).toEqual({
      AND: [
        { OR: [{ creatorId: alice.id }, { assigneeId: alice.id }] },
        { status: TaskStatus.IN_PROGRESS, priority: TaskPriority.HIGH },
        {
          OR: [
            { title: { contains: 'authentication', mode: 'insensitive' } },
            { description: { contains: 'authentication', mode: 'insensitive' } },
          ],
        },
      ],
    });
  });

  it('grants full update to creator and admin, status-only to non-creator assignee', () => {
    expect(canViewTask(alice, aliceTaskAssignedToBob)).toBe(true);
    expect(canViewTask(bob, aliceTaskAssignedToBob)).toBe(true);
    expect(canViewTask(charlie, aliceTaskAssignedToBob)).toBe(false);

    expect(
      resolveTaskUpdateCapability(alice, aliceTaskAssignedToBob, {
        title: 'New',
        status: TaskStatus.DONE,
      }),
    ).toEqual({ kind: 'full' });

    expect(
      resolveTaskUpdateCapability(admin, aliceTaskAssignedToBob, {
        title: 'Admin edit',
      }),
    ).toEqual({ kind: 'full' });

    expect(
      resolveTaskUpdateCapability(bob, aliceTaskAssignedToBob, {
        status: TaskStatus.DONE,
      }),
    ).toEqual({ kind: 'status_only' });

    expect(
      resolveTaskUpdateCapability(bob, aliceTaskAssignedToBob, {
        status: TaskStatus.DONE,
        title: 'Sneaky edit',
      }),
    ).toEqual({
      kind: 'forbidden',
      reason: 'Assignees can only update task status',
    });

    expect(canDeleteTask(alice, aliceTaskAssignedToBob)).toBe(true);
    expect(canDeleteTask(admin, aliceTaskAssignedToBob)).toBe(true);
    expect(canDeleteTask(bob, aliceTaskAssignedToBob)).toBe(false);
  });

  it('validates allowlisted sort expressions', () => {
    expect(parseTaskSort(undefined)).toEqual({
      field: 'createdAt',
      direction: 'desc',
    });
    expect(parseTaskSort('dueDate:asc')).toEqual({
      field: 'dueDate',
      direction: 'asc',
    });
    expect(parseTaskSort('passwordHash:asc')).toBeNull();
    expect(parseTaskSort('createdAt:sideways')).toBeNull();
    expect(parseTaskSort('createdAt')).toBeNull();
  });
});
