import { act, renderHook } from '@testing-library/react';
import { describe, expect, it, vi } from 'vitest';
import { useItineraryChanges } from './useItineraryChanges.js';

const original = {
  'Day 1': [{ id: 'a', time: '11:00' }, { id: 'b', time: '14:00' }],
  'Day 2': [{ id: 'meal', timeLocked: true, time: '12:00' }],
};
const reordered = { ...original, 'Day 1': [...original['Day 1']].reverse() };
const remote = { ...original, 'Day 2': [{ id: 'meal', timeLocked: true, time: '13:00' }] };

function mount() {
  let settle;
  const updateItinerary = vi.fn().mockImplementationOnce(() => new Promise((resolve, reject) => {
    settle = { resolve, reject };
  }));
  const deps = {
    attachmentHydrationVersionRef: { current: 1 }, dirtyBranchesRef: { current: {} },
    lastLocalWriteAtRef: { current: 0 }, setItineraryState: vi.fn(), setSyncStatus: vi.fn(), toast: { error: vi.fn() },
    meta: { startDate: '2030-01-01', endDate: '2030-01-02' }, repository: { updateItinerary },
  };
  const { result, rerender } = renderHook(itinerary => useItineraryChanges({ ...deps, itinerary }), { initialProps: original });
  act(() => result.current.change(reordered));
  return { ...deps, result, rerender, settle, updateItinerary };
}

describe('immediate itinerary edits', () => {
  it('only writes the day touched, applying other collaborators’ times when the write finishes', async () => {
    const ctx = mount();
    expect(ctx.updateItinerary).toHaveBeenCalledWith(reordered, {
      itinerary: original, meta: ctx.meta, days: { 'Day 1': reordered['Day 1'] },
    });
    const synced = { ...reordered, 'Day 2': remote['Day 2'] };
    ctx.result.current.receive(synced);
    expect(ctx.setItineraryState).toHaveBeenLastCalledWith(reordered);
    await act(async () => ctx.settle.resolve());
    expect(ctx.setItineraryState).toHaveBeenLastCalledWith(synced);
    expect(ctx.dirtyBranchesRef.current.itinerary).toBe(false);
  });

  it('restores a newly locked reservation if a simultaneous drag was rejected, discarding dependent moves', async () => {
    const ctx = mount();
    ctx.rerender(reordered);
    ctx.result.current.change(original);
    const updated = { ...remote, 'Day 1': [{ id: 'a', timeLocked: true, time: '10:30' }] };
    ctx.result.current.receive(updated);
    await act(async () => ctx.settle.reject({ code: 'planning/stale' }));
    expect(ctx.updateItinerary).toHaveBeenCalledTimes(1);
    expect(ctx.setItineraryState).toHaveBeenLastCalledWith(updated);
    expect(ctx.toast.error).toHaveBeenCalledOnce();
  });
});
