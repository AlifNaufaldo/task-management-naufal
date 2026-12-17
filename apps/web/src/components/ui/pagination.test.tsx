import { render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { describe, expect, it, vi } from 'vitest';
import { buildPaginationTokens, Pagination } from './pagination';

describe('Pagination and buildPaginationTokens', () => {
  it('builds windowed page tokens with ellipses for large page counts', () => {
    expect(buildPaginationTokens(1, 5)).toEqual([1, 2, 3, 4, 5]);
    expect(buildPaginationTokens(1, 12)).toEqual([1, 2, 'ellipsis-end', 12]);
    expect(buildPaginationTokens(6, 12)).toEqual([
      1,
      'ellipsis-start',
      5,
      6,
      7,
      'ellipsis-end',
      12,
    ]);
    expect(buildPaginationTokens(12, 12)).toEqual([
      1,
      'ellipsis-start',
      11,
      12,
    ]);
  });

  it('renders Showing X–Y of Z summary, aria-current page button, Previous/Next navigation, and page-size selector', async () => {
    const user = userEvent.setup();
    const onPageChange = vi.fn();
    const onPageSizeChange = vi.fn();

    render(
      <Pagination
        ariaLabel="Tasks pagination"
        page={3}
        limit={10}
        total={95}
        totalPages={10}
        itemLabel="tasks"
        onPageChange={onPageChange}
        onPageSizeChange={onPageSizeChange}
      />,
    );

    expect(
      screen.getByRole('navigation', { name: 'Tasks pagination' }),
    ).toBeInTheDocument();
    expect(screen.getByText('21–30')).toBeInTheDocument();
    expect(screen.getByText('95')).toBeInTheDocument();

    const currentPageButton = screen.getByRole('button', { name: 'Page 3' });
    expect(currentPageButton).toHaveAttribute('aria-current', 'page');

    await user.click(screen.getByRole('button', { name: 'Page 4' }));
    expect(onPageChange).toHaveBeenCalledWith(4);

    await user.click(screen.getByRole('button', { name: /previous/i }));
    expect(onPageChange).toHaveBeenCalledWith(2);

    await user.click(screen.getByRole('button', { name: /next/i }));
    expect(onPageChange).toHaveBeenCalledWith(4);

    await user.selectOptions(screen.getByLabelText(/rows per page/i), '20');
    expect(onPageSizeChange).toHaveBeenCalledWith(20);
  });

  it('disables Previous on page 1 and Next on the final page', () => {
    const onPageChange = vi.fn();
    const { rerender } = render(
      <Pagination
        ariaLabel="Comments pagination"
        page={1}
        limit={20}
        total={40}
        totalPages={2}
        itemLabel="comments"
        onPageChange={onPageChange}
      />,
    );

    expect(screen.getByRole('button', { name: /previous/i })).toBeDisabled();
    expect(screen.getByRole('button', { name: /next/i })).not.toBeDisabled();

    rerender(
      <Pagination
        ariaLabel="Comments pagination"
        page={2}
        limit={20}
        total={40}
        totalPages={2}
        itemLabel="comments"
        onPageChange={onPageChange}
      />,
    );

    expect(screen.getByRole('button', { name: /previous/i })).not.toBeDisabled();
    expect(screen.getByRole('button', { name: /next/i })).toBeDisabled();
  });
});
