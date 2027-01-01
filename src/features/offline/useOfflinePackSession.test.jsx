import { afterEach, describe, expect, it, vi } from 'vitest';
import React from 'react';
import { fireEvent, render, renderHook, screen } from '@testing-library/react';
import { OfflinePackButton } from './OfflinePackButton.jsx';
import { clearAccountPacks, clearPack, savePack } from './offlinePack.js';
import { useOfflinePackSession } from './useOfflinePackSession.js';
import { buildOfflineTripSnapshot, readOfflineTripSnapshot, listOfflineTripSummaries, removeOfflineTripSnapshot, setPackReservation, writeOfflineTripSnapshot } from './offlineTripCache.js';

vi.mock('./offlinePack.js', () => ({
  clearAccountPacks: vi.fn(async () => {}),
  clearPack: vi.fn(async () => {}),
  syncPackFiles: vi.fn(async () => null),
  savePack: vi.fn(async () => {}),
}));

afterEach(() => {
  vi.unstubAllGlobals();
  vi.clearAllMocks();
  localStorage.clear();
});

describe('private pack lifecycle', () => {
  it('clears the previous account only when switching accounts or signing out', () => {
    const { rerender, unmount } = renderHook((uid) => useOfflinePackSession(uid), { initialProps: 'alice' });
    rerender('alice');
    expect(clearAccountPacks).not.toHaveBeenCalled();
    rerender('bob');
    rerender('');
    unmount();
    expect(clearAccountPacks.mock.calls).toEqual([['alice'], ['bob']]);
  });

  it('pins a downloaded bundle automatically without losing its hotel or emergency contacts on rotation', async () => {
    vi.stubGlobal('indexedDB', {});
    const store = (roomId) => writeOfflineTripSnapshot(buildOfflineTripSnapshot({
      roomId, meta: { title: roomId }, itinerary: [],
    }), 'alice');
    const offline = { accountUid: 'alice', roomId: 'A', repository: { writeOfflineSnapshot: () => store('A') }, isOnline: true };
    render(<OfflinePackButton offline={offline} tickets={[]} />);
    fireEvent.click(screen.getByRole('button', { name: '離線旅行包' }));
    fireEvent.change(await screen.findByLabelText(/住宿資訊/), { target: { value: '飯店 A' } });
    fireEvent.change(screen.getByLabelText(/緊急聯絡/), { target: { value: '聯絡人 A' } });
    fireEvent.click(screen.getByRole('button', { name: '下載至此裝置' }));
    await screen.findByText(/已保存行程/);
    expect(savePack).toHaveBeenCalledWith('alice', 'A', expect.objectContaining({ hotel: '飯店 A', emergency: '聯絡人 A' }));
    for (const roomId of ['B', 'C', 'D']) expect(store(roomId).ok).toBe(true);
    expect(readOfflineTripSnapshot('A', 'alice')).toMatchObject({ hasPack: true });
    expect(clearPack).not.toHaveBeenCalledWith('alice', 'A');
  });

  it('keeps an explicit pack and its updated itinerary when a fourth trip is opened', () => {
    vi.stubGlobal('indexedDB', {});
    const write = (roomId, cachedAt) => writeOfflineTripSnapshot({
      ...buildOfflineTripSnapshot({ roomId, meta: { title: roomId }, itinerary: [] }), cachedAt,
    }, 'alice');
    expect(write('A', 1).ok).toBe(true);
    expect(setPackReservation('alice', 'A', true).ok).toBe(true);
    expect(write('A', 2).ok).toBe(true);
    expect(write('B', 3).ok).toBe(true);
    expect(write('C', 4).ok).toBe(true);
    expect(write('D', 5).ok).toBe(true);
    expect(listOfflineTripSummaries('alice').map((entry) => entry.roomId)).toEqual(['D', 'C', 'A']);
    expect(readOfflineTripSnapshot('A', 'alice')).toMatchObject({ cachedAt: 2, hasPack: true });
    expect(clearPack).not.toHaveBeenCalledWith('alice', 'A');

    expect(setPackReservation('alice', 'C', true).ok).toBe(true);
    expect(setPackReservation('alice', 'D', true).ok).toBe(true);
    expect(write('E', 6)).toEqual({ ok: false, reason: 'pack-limit' });
    expect(listOfflineTripSummaries('alice').map((entry) => entry.roomId)).toEqual(['D', 'C', 'A']);
    expect(setPackReservation('alice', 'C', false).ok).toBe(true);
    expect(write('E', 7).ok).toBe(true);
    expect(listOfflineTripSummaries('alice').map((entry) => entry.roomId)).toEqual(['E', 'D', 'A']);
  });

  it('reports failure and preserves offline access when an explicit pack deletion is denied', async () => {
    vi.stubGlobal('indexedDB', {});
    const snapshot = buildOfflineTripSnapshot({ roomId: 'A', meta: { title: 'A' }, itinerary: [] });
    writeOfflineTripSnapshot(snapshot, 'alice');
    setPackReservation('alice', 'A', true);
    clearPack.mockRejectedValueOnce(new Error('denied'));
    const clear = () => removeOfflineTripSnapshot('A', 'alice', { waitForFiles: true });
    expect(await clear()).toEqual({ ok: false, reason: 'pack-clear-failed' });
    expect(readOfflineTripSnapshot('A', 'alice')).toMatchObject({ hasPack: true });
    expect(await clear()).toEqual({ ok: true });
    expect(readOfflineTripSnapshot('A', 'alice')).toBeNull();
  });

  it('drops only the revoked or evicted room’s pack, even if a snapshot already disappeared', () => {
    vi.stubGlobal('indexedDB', {});
    for (const [index, roomId] of ['room1', 'room2', 'room3', 'room4'].entries()) {
      const snapshot = buildOfflineTripSnapshot({ roomId, meta: { title: roomId }, itinerary: [] });
      expect(writeOfflineTripSnapshot({ ...snapshot, cachedAt: 100 + index }, 'alice').ok).toBe(true);
    }
    expect(clearPack.mock.calls).toEqual([['alice', 'room1']]);
    removeOfflineTripSnapshot('room2', 'alice');
    removeOfflineTripSnapshot('unknown', 'bob');
    expect(clearPack.mock.calls).toEqual([['alice', 'room1'], ['alice', 'room2'], ['bob', 'unknown']]);
  });
});
