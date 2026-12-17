import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { act, fireEvent, render, screen, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import type { UserOption } from '@/lib/types';
import {
  ActiveFilterChips,
  AssigneeFilterSelect,
  DesktopFilterPopover,
  MobileFilterDrawer,
  TaskFilterFields,
  type TaskFilterState,
} from './task-filters';
import { TasksView } from './tasks-view';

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

describe('TaskFilterFields, ActiveFilterChips, MobileFilterDrawer, and TasksView controls', () => {
  beforeEach(() => {
    currentSearchString = '';
    replaceMock.mockReset();
  });

  afterEach(() => {
    vi.useRealTimers();
  });

  it('renders status, priority, assignee, and sort controls with human labels and invokes callbacks on selection', async () => {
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

    expect(screen.getByRole('option', { name: 'To Do' })).toBeInTheDocument();
    expect(screen.getByRole('option', { name: 'In Progress' })).toBeInTheDocument();
    expect(screen.getByRole('option', { name: 'Done' })).toBeInTheDocument();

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

  it('stages draft changes inside MobileFilterDrawer without inline duplicate reset, committing on Apply filters and clearing on Clear all', async () => {
    const user = userEvent.setup();
    const onClose = vi.fn();
    const onApplyFilters = vi.fn();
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
        onApplyFilters={onApplyFilters}
        onResetFilters={onResetFilters}
        hasActiveFilters={true}
      />,
    );

    const dialog = screen.getByRole('dialog', { name: /filter and sort tasks/i });
    expect(dialog).toBeInTheDocument();
    expect(
      within(dialog).queryByRole('button', { name: /reset filters/i }),
    ).not.toBeInTheDocument();

    await user.selectOptions(within(dialog).getByLabelText(/status/i), 'DONE');
    await user.selectOptions(within(dialog).getByLabelText(/priority/i), 'HIGH');
    expect(onApplyFilters).not.toHaveBeenCalled();

    await user.click(within(dialog).getByRole('button', { name: /apply filters/i }));
    expect(onApplyFilters).toHaveBeenCalledWith({
      status: 'DONE',
      priority: 'HIGH',
      assigneeId: '',
      sort: 'createdAt:desc',
    });
    expect(onClose).toHaveBeenCalledTimes(1);

    await user.click(within(dialog).getByRole('button', { name: /clear all/i }));
    expect(onResetFilters).toHaveBeenCalledTimes(1);
    expect(onClose).toHaveBeenCalledTimes(2);

    await user.keyboard('{Escape}');
    expect(onClose).toHaveBeenCalledTimes(3);
  });

  it('renders dismissible ActiveFilterChips for active filters and search query', async () => {
    const user = userEvent.setup();
    const onRemoveFilter = vi.fn();
    const onClearSearch = vi.fn();
    const onClearAll = vi.fn();

    render(
      <ActiveFilterChips
        filters={{
          status: 'IN_PROGRESS',
          priority: 'HIGH',
          assigneeId: '11111111-1111-4111-8111-111111111102',
          sort: 'priority:desc',
        }}
        searchQuery="auth"
        userOptions={USER_OPTIONS}
        onRemoveFilter={onRemoveFilter}
        onClearSearch={onClearSearch}
        onClearAll={onClearAll}
      />,
    );

    expect(screen.getByText('Search: "auth"')).toBeInTheDocument();
    expect(screen.getByText('Status: In Progress')).toBeInTheDocument();
    expect(screen.getByText('Priority: High')).toBeInTheDocument();
    expect(screen.getByText('Assignee: Alice Nguyen')).toBeInTheDocument();
    expect(screen.getByText('Sort: Priority')).toBeInTheDocument();

    await user.click(
      screen.getByRole('button', { name: /remove status: in progress filter/i }),
    );
    expect(onRemoveFilter).toHaveBeenCalledWith('status');

    await user.click(
      screen.getByRole('button', { name: /remove search: "auth" filter/i }),
    );
    expect(onClearSearch).toHaveBeenCalledTimes(1);

    await user.click(screen.getByRole('button', { name: /clear all/i }));
    expect(onClearAll).toHaveBeenCalledTimes(1);
  });

  it('debounces search input by 300ms, switches segmented status tabs & List/Board view, and clears via mobile filter drawer in TasksView', () => {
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
    expect(searchInput).toHaveAttribute('type', 'text');
    fireEvent.change(searchInput, { target: { value: 'authentication' } });
    expect(
      screen.getByRole('button', { name: /clear search/i }),
    ).toBeInTheDocument();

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

    fireEvent.click(screen.getByRole('tab', { name: /in progress/i }));
    expect(replaceMock).toHaveBeenLastCalledWith(
      '/tasks?status=IN_PROGRESS',
      { scroll: false },
    );

    fireEvent.click(screen.getByRole('button', { name: /^list$/i }));
    expect(replaceMock).toHaveBeenLastCalledWith(
      '/tasks?status=TODO&view=list',
      { scroll: false },
    );

    fireEvent.click(screen.getByRole('button', { name: /filters & sort/i }));
    const drawer = screen.getByRole('dialog', { name: /filter and sort tasks/i });
    expect(drawer).toBeInTheDocument();

    fireEvent.click(within(drawer).getByRole('button', { name: /clear all/i }));
    expect(replaceMock).toHaveBeenLastCalledWith('/tasks', { scroll: false });
  });

  it('opens DesktopFilterPopover, updates priority/assignee, and closes on Escape', async () => {
    const user = userEvent.setup();
    const onChangeFilter = vi.fn();
    const onResetFilters = vi.fn();

    render(
      <DesktopFilterPopover
        filters={{
          ...DEFAULT_FILTERS,
          priority: 'HIGH',
        }}
        userOptions={USER_OPTIONS}
        onChangeFilter={onChangeFilter}
        onResetFilters={onResetFilters}
        hasActiveFilters={true}
      />,
    );

    const trigger = screen.getByRole('button', { name: /filters/i });
    expect(trigger).toHaveTextContent('1');

    await user.click(trigger);
    const region = screen.getByRole('region', { name: /task filters/i });
    expect(region).toBeInTheDocument();

    await user.selectOptions(within(region).getByLabelText(/priority/i), 'LOW');
    expect(onChangeFilter).toHaveBeenCalledWith('priority', 'LOW');

    await user.selectOptions(
      within(region).getByLabelText(/assignee/i),
      'unassigned',
    );
    expect(onChangeFilter).toHaveBeenCalledWith('assigneeId', 'unassigned');

    await user.keyboard('{Escape}');
    expect(
      screen.queryByRole('region', { name: /task filters/i }),
    ).not.toBeInTheDocument();
  });

  it('opens AssigneeFilterSelect, lists users and Unassigned, and invokes onChange', async () => {
    const user = userEvent.setup();
    const onChange = vi.fn();

    render(
      <AssigneeFilterSelect
        value=""
        userOptions={USER_OPTIONS}
        onChange={onChange}
      />,
    );

    const trigger = screen.getByRole('button', { name: /filter by assignee/i });
    expect(trigger).toHaveTextContent('Assignee');

    await user.click(trigger);
    const listbox = screen.getByRole('listbox', { name: /assignee options/i });
    expect(listbox).toBeInTheDocument();

    await user.click(within(listbox).getByRole('button', { name: 'Bob Martinez' }));
    expect(onChange).toHaveBeenCalledWith('11111111-1111-4111-8111-111111111103');
  });
});
