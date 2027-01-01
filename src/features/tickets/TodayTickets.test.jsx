import React from 'react';
import { describe, it, vi, expect } from 'vitest';
import { fireEvent, render, screen } from '@testing-library/react';
import { TodayTickets } from './TodayTickets.jsx';
import { TicketEditorModal } from './TicketEditorModal.jsx';

const common = { id: 'one', title: '園區票', dayId: 'Day 1', audienceType: 'all', ticketType: 'attachment',
  attachmentKind: 'image', storagePath: 'rooms/trip/tickets/one/1.png', url: 'https://untrusted.test/a.png' };
const mine = { ...common, id: 'two', title: '本人票', placeId: 'park', audienceType: 'members',
  assignedMembers: ['Alice'], storagePath: 'rooms/trip/tickets/two/2.png' };
const props = { tickets: [common, mine, { ...mine, id: 'other', title: '別人', assignedMembers: ['Bob'] },
  { ...common, id: 'd2', dayId: 'Day 2', title: '明天' }],
  placeId: 'park', members: ['Alice', 'Bob'], activeMember: 'Alice', dayId: 'Day 1', roomId: 'trip',
};

describe('in-trip tickets', () => {
  it('prioritizes the next stop and loads only the selected member and shared tickets, using protected blob URLs', async () => {
    const repository = { readAttachment: vi.fn(async ({ storagePath }) => `blob:${storagePath.split('/')[3]}`) };
    render(<TodayTickets {...props} repository={repository} />);
    const buttons = screen.getAllByRole('button');
    expect(buttons).toHaveLength(2);
    expect(buttons[0]).toHaveTextContent('本人票');
    expect(buttons[1]).toHaveTextContent('園區票');
    expect(repository.readAttachment).not.toHaveBeenCalled();
    fireEvent.click(buttons[0]);
    const image = await screen.findByRole('img', { name: '本人票' });
    expect(image).toHaveAttribute('src', 'blob:two');
    fireEvent.touchStart(image, { touches: [{ clientX: 200, clientY: 200 }] });
    fireEvent.touchEnd(image, { touches: [], changedTouches: [{ clientX: 60, clientY: 195 }] });
    expect(await screen.findByRole('img', { name: '園區票' })).toHaveAttribute('src', 'blob:one');
    fireEvent.click(screen.getByRole('button', { name: '放大 2 倍' }));
    expect(screen.getByRole('button', { name: '還原' })).toHaveAttribute('aria-pressed', 'true');
    fireEvent.click(screen.getByRole('button', { name: '關閉票券' }));
    expect(screen.queryByRole('dialog')).toBeNull();
  });

  it('only offers common tickets when no identity is selected, and delegates protected PDFs to the existing opener', () => {
    const open = vi.fn();
    render(<TodayTickets {...props} tickets={[mine, { ...common, attachmentKind: 'pdf' }]} activeMember="" onOpenAttachment={open} />);
    fireEvent.click(screen.getByRole('button', { name: /園區票/ }));
    expect(open).toHaveBeenCalledWith(expect.objectContaining({ id: 'one', storagePath: common.storagePath }));
    expect(screen.queryByText('本人票')).toBeNull();
  });

  it('saves a linked stop in the ticket without changing the itinerary', () => {
    const onSubmit = vi.fn();
    const itinerary = { 'Day 1': [{ id: 'park', name: '遊樂園', time: '09:00' }] };
    render(<TicketEditorModal mode="edit" ticket={common} members={props.members} existingDays={['Day 1']}
      itinerary={itinerary} onClose={vi.fn()} onSubmit={onSubmit} />);
    fireEvent.change(screen.getByTestId('ticket-place-select'), { target: { value: 'park' } });
    fireEvent.click(screen.getByTestId('ticket-submit-button'));
    expect(onSubmit).toHaveBeenCalledWith(expect.objectContaining({
      ticket: expect.objectContaining({ placeId: 'park', dayId: 'Day 1' }),
    }));
    expect(itinerary['Day 1'][0].time).toBe('09:00');
  });
});
