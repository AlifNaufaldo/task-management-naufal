import { render, screen, waitFor } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { describe, expect, it, vi } from 'vitest';
import type { TaskItem, UserOption } from '@/lib/types';
import { TaskFormModal } from './task-form-modal';

const USER_OPTIONS: UserOption[] = [
  { id: '11111111-1111-4111-8111-111111111102', name: 'Alice Nguyen' },
  { id: '11111111-1111-4111-8111-111111111103', name: 'Bob Martinez' },
];

const EXISTING_TASK: TaskItem = {
  id: '22222222-2222-4222-8222-000000000001',
  title: 'Harden cookie authentication token rotation',
  description: 'Verify family revocation on token reuse.',
  status: 'IN_PROGRESS',
  priority: 'HIGH',
  dueDate: '2026-12-25T17:00:00.000Z',
  creatorId: '11111111-1111-4111-8111-111111111101',
  assigneeId: '11111111-1111-4111-8111-111111111102',
  creator: {
    id: '11111111-1111-4111-8111-111111111101',
    name: 'Admin Operator',
  },
  assignee: {
    id: '11111111-1111-4111-8111-111111111102',
    name: 'Alice Nguyen',
  },
  createdAt: '2026-12-10T10:00:00.000Z',
  updatedAt: '2026-12-12T10:00:00.000Z',
  _count: {
    comments: 2,
  },
};

describe('TaskFormModal', () => {
  it('validates required title with Zod, renders clean human option labels without enum leaks, and blocks blank submission', async () => {
    const user = userEvent.setup();
    const onSubmitTask = vi.fn().mockResolvedValue(undefined);
    const onClose = vi.fn();

    render(
      <TaskFormModal
        open={true}
        mode="create"
        userOptions={USER_OPTIONS}
        onClose={onClose}
        onSubmitTask={onSubmitTask}
      />,
    );

    const assigneeSelect = screen.getByLabelText(/assignee/i);
    expect(assigneeSelect).toBeInTheDocument();
    expect(screen.getByRole('option', { name: 'Unassigned' })).toBeInTheDocument();
    expect(screen.getByRole('option', { name: 'Alice Nguyen' })).toBeInTheDocument();
    expect(screen.getByRole('option', { name: 'Bob Martinez' })).toBeInTheDocument();
    expect(screen.getByRole('option', { name: 'To Do' })).toBeInTheDocument();
    expect(screen.getByRole('option', { name: 'In Progress' })).toBeInTheDocument();
    expect(screen.getByRole('option', { name: 'Done' })).toBeInTheDocument();
    expect(screen.getByRole('option', { name: 'Low' })).toBeInTheDocument();
    expect(screen.getByRole('option', { name: 'Medium' })).toBeInTheDocument();
    expect(screen.getByRole('option', { name: 'High' })).toBeInTheDocument();
    expect(screen.queryByText(/IN_PROGRESS/)).not.toBeInTheDocument();

    await user.type(screen.getByLabelText(/title/i), '   ');
    await user.click(screen.getByRole('button', { name: /create task/i }));

    expect(await screen.findByText('Title is required')).toBeInTheDocument();
    expect(onSubmitTask).not.toHaveBeenCalled();
    expect(onClose).not.toHaveBeenCalled();
  });

  it('submits trimmed create payload with selected status, priority, dueDate ISO, and assigneeId', async () => {
    const user = userEvent.setup();
    const onSubmitTask = vi.fn().mockResolvedValue(undefined);
    const onClose = vi.fn();

    render(
      <TaskFormModal
        open={true}
        mode="create"
        userOptions={USER_OPTIONS}
        onClose={onClose}
        onSubmitTask={onSubmitTask}
      />,
    );

    await user.type(screen.getByLabelText(/title/i), '  Ship API integration tests  ');
    await user.type(
      screen.getByLabelText(/description/i),
      'Cover RBAC and event deduplication.',
    );
    await user.selectOptions(screen.getByLabelText(/status/i), 'IN_PROGRESS');
    await user.selectOptions(screen.getByLabelText(/priority/i), 'HIGH');
    await user.type(screen.getByLabelText(/due date/i), '2026-12-30');
    await user.selectOptions(
      screen.getByLabelText(/assignee/i),
      '11111111-1111-4111-8111-111111111103',
    );

    await user.click(screen.getByRole('button', { name: /create task/i }));

    await waitFor(() => {
      expect(onSubmitTask).toHaveBeenCalledWith({
        title: 'Ship API integration tests',
        description: 'Cover RBAC and event deduplication.',
        status: 'IN_PROGRESS',
        priority: 'HIGH',
        dueDate: '2026-12-30T17:00:00.000Z',
        assigneeId: '11111111-1111-4111-8111-111111111103',
      });
    });
    expect(onClose).toHaveBeenCalledTimes(1);
  });

  it('hydrates initial task values in edit mode and submits updated fields including unassigned null', async () => {
    const user = userEvent.setup();
    const onSubmitTask = vi.fn().mockResolvedValue(undefined);
    const onClose = vi.fn();

    render(
      <TaskFormModal
        open={true}
        mode="edit"
        initialTask={EXISTING_TASK}
        userOptions={USER_OPTIONS}
        onClose={onClose}
        onSubmitTask={onSubmitTask}
      />,
    );

    const titleInput = screen.getByLabelText(/title/i);
    expect(titleInput).toHaveValue('Harden cookie authentication token rotation');
    expect(screen.getByLabelText(/due date/i)).toHaveValue('2026-12-25');
    expect(screen.getByLabelText(/assignee/i)).toHaveValue(
      '11111111-1111-4111-8111-111111111102',
    );

    await user.clear(titleInput);
    await user.type(titleInput, 'Finalized refresh token family rotation');
    await user.selectOptions(screen.getByLabelText(/status/i), 'DONE');
    await user.selectOptions(screen.getByLabelText(/assignee/i), '');

    await user.click(screen.getByRole('button', { name: /save changes/i }));

    await waitFor(() => {
      expect(onSubmitTask).toHaveBeenCalledWith({
        title: 'Finalized refresh token family rotation',
        description: 'Verify family revocation on token reuse.',
        status: 'DONE',
        priority: 'HIGH',
        dueDate: '2026-12-25T17:00:00.000Z',
        assigneeId: null,
      });
    });
    expect(onClose).toHaveBeenCalledTimes(1);
  });
});
