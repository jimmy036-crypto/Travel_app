import { act, renderHook } from '@testing-library/react';
import { describe, expect, it, vi } from 'vitest';
import { usePlacePlanner } from './usePlacePlanner.js';

const initial = () => ({
  itinerary: {
    'Day 1': [{ id: 'hotel', name: '旅館', time: '09:00', stayTime: '60', placePhoto: { storagePath: 'p', url: 'blob:x' } }],
    'Day 2': [{ id: 'reservation', name: '餐廳', time: '13:00', timeLocked: true }],
  },
  pendingPlaces: { indoor: { id: 'indoor', name: '咖啡店', indoor: true, votes: { member: true } } },
  local: false, accountUid: 'member', currentDay: 'Day 1', isOnline: true,
  repository: { updatePlanning: vi.fn().mockResolvedValue(undefined) },
  toast: { warning: vi.fn(), error: vi.fn(), success: vi.fn() },
  dirtyBranchesRef: { current: {} }, lastLocalWriteAtRef: { current: 0 },
  setSyncStatus: vi.fn(), setBackupItin: vi.fn(), clearOptimizationSummary: vi.fn(),
  handleDaySwitch: vi.fn(), setActiveTab: vi.fn(),
});

describe('shared planner mutations', () => {
  it('writes only the intended vote and uses one patch to move selected places into a day', async () => {
    const ctx = initial();
    const { result } = renderHook(() => usePlacePlanner(ctx));
    await act(async () => { await result.current.vote(result.current.pending[0]); });
    expect(ctx.repository.updatePlanning).toHaveBeenCalledWith({ vote: { uid: 'member', id: 'indoor', value: false } });
    await act(async () => { await result.current.schedule(result.current.pending, 'Day 2', '-reservation', '45', true); });
    const patch = ctx.repository.updatePlanning.mock.calls[1][0];
    expect(patch.places).toEqual({ indoor: null });
    expect(Object.keys(patch.days)).toEqual(['Day 2']);
    expect(patch.days['Day 2'][0]).toMatchObject({ name: '咖啡店', stayTime: '45', time: '' });
    expect(patch.days['Day 2'][0]).not.toHaveProperty('votes');
    expect(patch.days['Day 2'][1]).toEqual(ctx.itinerary['Day 2'][0]);
    expect(ctx.handleDaySwitch).toHaveBeenCalledWith('Day 2');
  });
  it('returns the original stop to the same trip on a swap and leaves other days out of the patch', async () => {
    const ctx = initial();
    const { result } = renderHook(() => usePlacePlanner(ctx));
    const next = { ...ctx.itinerary, 'Day 1': [{ id: 'cafe', name: '咖啡店', time: '09:00' }] };
    await act(async () => { await result.current.swap(ctx.itinerary['Day 1'][0], result.current.pending[0], next); });
    expect(ctx.repository.updatePlanning).toHaveBeenCalledWith({
      days: { 'Day 1': next['Day 1'] },
      places: { indoor: null, hotel: {
        ...ctx.itinerary['Day 1'][0], fromSchedule: true, placePhoto: { storagePath: 'p', url: '' },
      } },
    }, { itinerary: ctx.itinerary, meta: ctx.meta, pendingPlaces: ctx.pendingPlaces });
  });
  it('rejects unavailable or overlapping saves and never confirms a failed write', async () => {
    const ctx = initial();
    const { result, rerender } = renderHook((isOnline) => usePlacePlanner({ ...ctx, isOnline }), { initialProps: false });
    await act(async () => { expect(await result.current.save({ name: 'A' })).toBe(false); });
    rerender(true);
    ctx.dirtyBranchesRef.current.itinerary = true;
    await act(async () => { expect(await result.current.save({ name: 'A' })).toBe(false); });
    expect(ctx.repository.updatePlanning).not.toHaveBeenCalled();
    ctx.dirtyBranchesRef.current.itinerary = false;
    ctx.repository.updatePlanning.mockRejectedValueOnce(Error('disconnected'));
    await act(async () => { expect(await result.current.save({ name: 'A' })).toBe(false); });
    expect(ctx.toast.error).toHaveBeenCalledOnce();
    expect(ctx.toast.success).not.toHaveBeenCalled();
    expect(result.current.busy).toBe(false);
  });
});
