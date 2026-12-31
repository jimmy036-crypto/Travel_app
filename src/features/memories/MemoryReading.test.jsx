import React from 'react';
import { fireEvent, render, screen, within } from '@testing-library/react';
import { describe, expect, it, vi } from 'vitest';
import { MemoriesPage } from './MemoriesPage.jsx';

const memory = { roomId: 'a', title: '京都散步', destination: '京都', startDate: '2025-01-01', endDate: '2025-01-07', archived: true, note: '河邊的光', visits: {} };
describe('read-first travel memories', () => {
  it('features just the newest matching trip and counts only confirmed visits', () => {
    const records = {
      first: { ...memory, visits: { a: { status: 'visited' }, b: { status: 'wishlist' }, c: { status: 'missed' } } },
      older: { ...memory, title: '夜間列車', startDate: '2024-12-31', endDate: '2025-01-01', visits: { d: { status: 'wishlist' } } },
    };
    const { rerender } = render(<MemoriesPage memories={records} />);
    const [first, older] = screen.getAllByTestId('memory-card');
    expect(first).toHaveAttribute('data-featured', 'true');
    expect(within(first).getByText('1 筆到訪')).toBeVisible();
    expect(older).toHaveAttribute('data-featured', 'false');
    expect(within(older).getByText('2024.12.31 – 2025.01.01')).toBeVisible();
    rerender(<MemoriesPage memories={records} query="夜間" />);
    expect(screen.getByTestId('memory-card')).toHaveAttribute('data-featured', 'true');
    expect(screen.queryByText(/筆到訪/)).not.toBeInTheDocument();
  });
  it('shows an unsaved status only after the archive subscription confirms it', () => {
    const { rerender } = render(<MemoriesPage memories={{ a: memory }} />);
    expect(screen.queryByText('尚未永久保存')).not.toBeInTheDocument();
    rerender(<MemoriesPage memories={{ a: memory }} archiveSummaries={{ a: null }} />);
    expect(screen.getByText('尚未永久保存')).toBeVisible();
  });
  it('opens the personal story when the source trip is gone', () => {
    const open = vi.fn();
    render(<MemoriesPage memories={{ a: memory }} trips={[]} onView={open} />);
    fireEvent.click(screen.getByRole('button', { name: '重溫這趟旅行：京都散步' }));
    expect(open).toHaveBeenCalledWith('a');
    expect(screen.queryByRole('button', { name: '補充回憶與到訪' })).not.toBeInTheDocument();
  });
  it('shows incomplete preservation honestly even after archiving', () => {
    render(<MemoriesPage memories={{ a: memory }} archiveSummaries={{ a: { state: 'partial', saved: 4, total: 12 } }} onView={() => {}} />);
    expect(screen.getByText(/4\/12/)).toBeVisible();
    expect(screen.getByText(/尚未全部保存/)).toBeVisible();
    expect(screen.queryByText('已永久保存')).not.toBeInTheDocument();
  });
  it('leads each edition with its most recent entry and uses only the private cover or the actual note', () => {
    const records = {
      photo: { ...memory, title: '海岸列車', startDate: '2026-02-12', note: '' },
      quote: { ...memory, title: '雨中散步', startDate: '2025-10-02', note: '雨聲蓋過風聲。' },
      ticket: { ...memory, title: '日光', startDate: '2025-09-18', note: '' },
    };
    const open = vi.fn();
    render(<MemoriesPage memories={records} onView={open} renderCover={(entry) => entry.roomId === 'photo' ? <img alt="私人封面" /> : null} />);
    const [photo, quote, ticket] = screen.getAllByTestId('memory-card');
    expect(photo).toHaveAttribute('data-lead', 'true');
    expect(within(photo).getByRole('img', { name: '私人封面' })).toBeVisible();
    expect(quote).toHaveAttribute('data-lead', 'true');
    expect(within(quote).getByText('雨聲蓋過風聲。')).toBeVisible();
    expect(ticket).toHaveAttribute('data-lead', 'false');
    expect(ticket).toHaveAttribute('data-artwork', 'ticket');
    expect(within(ticket).queryByRole('img')).not.toBeInTheDocument();
    fireEvent.click(within(ticket).getByRole('button', { name: '重溫這趟旅行：日光' }));
    expect(open).toHaveBeenCalledWith('ticket');
  });
  it('offers one secondary review entry and leaves completed preservation details to the reader', () => {
    const review = vi.fn();
    render(<MemoriesPage memories={{ a: memory }} onReview={review} archiveSummaries={{ a: { state: 'complete' } }} />);
    fireEvent.click(screen.getByRole('button', { name: '年度回顧' }));
    expect(review).toHaveBeenCalledOnce();
    expect(screen.queryByText('已永久保存')).not.toBeInTheDocument();
    expect(screen.queryByLabelText('回顧年份')).not.toBeInTheDocument();
  });
});
