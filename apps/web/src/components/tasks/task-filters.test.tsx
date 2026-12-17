import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { act, fireEvent, render, screen, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import {
  MobileFilterDrawer,
  TaskFilterFields,
  type TaskFilterState,
} from './task-filters';
import { TasksView } from './tasks-view';
import type { UserOption } from '@/lib/types';

const replaceMock = vi.fn();
let currentSearchString = '';

vi.mock('next/navigation', () => ({
  useRouter: () => ({
    replace: replaceMock,
    push: vi.fn(),
  }),
  usePathname: () => '/tasks',
  useSearchParams: () => new URLSearchParams(currentSearchString),
}));

vi.mock('@/providers/auth-provider', () => ({
  useCurrentUser: () => ({
    user: {
      id: '11111111-1111-4111-8111-111111111102',
      email: 'alice@example.com',
      name: 'Alice Nguyen',
      role: 'USER',
    },
  }),
}));

vi.mock('@/lib/api-client', () => ({
  ApiError: class ApiError extends Error {},
  apiFetch: vi.fn(async (path: string) => {
    if (path === '/users/options') {
      return {
        items: [
          { id: '11111111-1111-4111-8111-111111111102', name: 'Alice Nguyen' },
          { id: '11111111-1111-4111-8111-111111111103', name: 'Bob Martinez' },
        ],
      };
    }
    return {
      items: [],
      page: 1,
      limit: 10,
      total: 0,
      totalPages: 1,
    };
  }),
}));

const USER_OPTIONS: UserOption[] = [
  { id: '11111111-1111-4111-8111-111111111102', name: 'Alice Nguyen' },
  { id: '11111111-1111-4111-8111-111111111103', name: 'Bob Martinez' },
];

const DEFAULT_FILTERS: TaskFilterState = {
  status: '',
  priority: '',
  assigneeId: '',
  sort: 'createdAt:desc',
};

describe('TaskFilterFields, MobileFilterDrawer, and TasksView debounced search', () => {
  beforeEach(() => {
    currentSearchString = '';
    replaceMock.mockReset();
  });

  afterEach(() => {
    vi.useRealTimers();
  });

  it('renders status, priority, assignee, and sort controls and invokes callbacks on selection', async () => {
    const user = userEvent.setup();
    const onChangeFilter = vi.fn();
    const onResetFilters = vi.fn();

    render(
      <TaskFilterFields
        idPrefix="desktop-filter"
        filters={DEFAULT_FILTERS}
        userOptions={USER_OPTIONS}
        onChangeFilter={onChangeFilter}
        onResetFilters={onResetFilters}
        hasActiveFilters={true}
      />,
    );

    await user.selectOptions(screen.getByLabelText(/status/i), 'IN_PROGRESS');
    expect(onChangeFilter).toHaveBeenCalledWith('status', 'IN_PROGRESS');

    await user.selectOptions(screen.getByLabelText(/priority/i), 'HIGH');
    expect(onChangeFilter).toHaveBeenCalledWith('priority', 'HIGH');

    await user.selectOptions(screen.getByLabelText(/assignee/i), 'unassigned');
    expect(onChangeFilter).toHaveBeenCalledWith('assigneeId', 'unassigned');

    await user.selectOptions(screen.getByLabelText(/sort by/i), 'priority:desc');
    expect(onChangeFilter).toHaveBeenCalledWith('sort', 'priority:desc');

    await user.click(screen.getByRole('button', { name: /reset filters/i }));
    expect(onResetFilters).toHaveBeenCalledTimes(1);
  });

  it('opens mobile filter drawer, applies filter changes, clears all filters, and closes via Escape or Apply view', async () => {
    const user = userEvent.setup();
    const onClose = vi.fn();
    const onChangeFilter = vi.fn();
    const onResetFilters = vi.fn();

    render(
      <MobileFilterDrawer
        open={true}
        onClose={onClose}
        filters={{
          status: 'TODO',
          priority: 'MEDIUM',
          assigneeId: '',
          sort: 'createdAt:desc',
        }}
        userOptions={USER_OPTIONS}
        onChangeFilter={onChangeFilter}
        onResetFilters={onResetFilters}
        hasActiveFilters={true}
      />,
    );

    const dialog = screen.getByRole('dialog', { name: /filter and sort tasks/i });
    expect(dialog).toBeInTheDocument();

    await user.selectOptions(within(dialog).getByLabelText(/status/i), 'DONE');
    expect(onChangeFilter).toHaveBeenCalledWith('status', 'DONE');

    await user.click(within(dialog).getByRole('button', { name: /clear all/i }));
    expect(onResetFilters).toHaveBeenCalledTimes(1);

    await user.click(within(dialog).getByRole('button', { name: /apply view/i }));
    expect(onClose).toHaveBeenCalledTimes(1);

    await user.keyboard('{Escape}');
    expect(onClose).toHaveBeenCalledTimes(2);
  });

  it('debounces search input updates by 300ms and opens/clears the mobile filter drawer in TasksView', () => {
    vi.useFakeTimers();
    currentSearchString = 'status=TODO';

    const queryClient = new QueryClient({
      defaultOptions: {
        queries: { retry: false },
      },
    });

    render(
      <QueryClientProvider client={queryClient}>
        <TasksView />
      </QueryClientProvider>,
    );

    const searchInput = screen.getByLabelText(/search tasks/i);
    fireEvent.change(searchInput, { target: { value: 'authentication' } });

    act(() => {
      vi.advanceTimersByTime(250);
    });
    expect(replaceMock).not.toHaveBeenCalled();

    act(() => {
      vi.advanceTimersByTime(60);
    });
    expect(replaceMock).toHaveBeenCalledWith(
      '/tasks?status=TODO&q=authentication',
      { scroll: false },
    );

    fireEvent.click(screen.getByRole('button', { name: /filters & sort/i }));
    const drawer = screen.getByRole('dialog', { name: /filter and sort tasks/i });
    expect(drawer).toBeInTheDocument();

    fireEvent.click(within(drawer).getByRole('button', { name: /clear all/i }));
    expect(replaceMock).toHaveBeenLastCalledWith('/tasks', { scroll: false });
  });
});
