import { render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { describe, expect, it, vi } from 'vitest';
import { StatusPillSelect } from './status-pill-select';

describe('StatusPillSelect', () => {
  it('renders human status label without enum underscores and selects new status on click', async () => {
    const user = userEvent.setup();
    const onChange = vi.fn();

    render(
      <StatusPillSelect
        value="IN_PROGRESS"
        ariaLabel="Update status for Auth task"
        onChange={onChange}
      />,
    );

    const trigger = screen.getByRole('button', {
      name: 'Update status for Auth task',
    });
    expect(trigger).toHaveTextContent('In Progress');
    expect(trigger).not.toHaveTextContent('IN_PROGRESS');
    expect(trigger).toHaveAttribute('aria-expanded', 'false');

    await user.click(trigger);
    expect(trigger).toHaveAttribute('aria-expanded', 'true');

    const listbox = screen.getByRole('listbox', {
      name: 'Update status for Auth task',
    });
    expect(listbox).toBeInTheDocument();

    const activeOption = screen.getByRole('option', { name: 'In Progress' });
    expect(activeOption).toHaveAttribute('aria-selected', 'true');

    await user.click(screen.getByRole('option', { name: 'Done' }));
    expect(onChange).toHaveBeenCalledWith('DONE');
    expect(screen.queryByRole('listbox')).not.toBeInTheDocument();
  });

  it('supports keyboard navigation (ArrowDown, Enter, Escape) and outside-click dismissal', async () => {
    const user = userEvent.setup();
    const onChange = vi.fn();

    render(
      <div>
        <button type="button">Outside target</button>
        <StatusPillSelect
          value="TODO"
          ariaLabel="Change task status"
          onChange={onChange}
        />
      </div>,
    );

    const trigger = screen.getByRole('button', { name: 'Change task status' });
    trigger.focus();

    await user.keyboard('{ArrowDown}');
    expect(screen.getByRole('listbox')).toBeInTheDocument();

    await user.keyboard('{ArrowDown}{Enter}');
    expect(onChange).toHaveBeenCalledWith('IN_PROGRESS');
    expect(screen.queryByRole('listbox')).not.toBeInTheDocument();

    await user.click(trigger);
    expect(screen.getByRole('listbox')).toBeInTheDocument();

    await user.keyboard('{Escape}');
    expect(screen.queryByRole('listbox')).not.toBeInTheDocument();

    await user.click(trigger);
    expect(screen.getByRole('listbox')).toBeInTheDocument();

    await user.click(screen.getByRole('button', { name: 'Outside target' }));
    expect(screen.queryByRole('listbox')).not.toBeInTheDocument();
  });
});
