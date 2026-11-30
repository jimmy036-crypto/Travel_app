import React from 'react';
import { act, fireEvent, render, screen, within } from '@testing-library/react';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { MemoryPhotos } from './MemoryPhotos.jsx';
import TravelJournal from './TravelJournal.jsx';
import { useMemoryArchive } from './useMemoryArchive.js';

const mocks = vi.hoisted(() => ({ listeners: [], read: vi.fn() }));
vi.mock('../../firebase.js', () => ({ db: {}, storage: {} }));
vi.mock('firebase/database', () => ({ ref: (_, path) => path, onValue: (path, success, error) => { const stop = vi.fn(); mocks.listeners.push({ path, success, error, stop }); return stop; } }));
vi.mock('firebase/storage', () => ({ ref: (_, path) => path, getBlob: mocks.read }));
function Photos({ uid }) { const archive = useMemoryArchive(uid, 'a'); return <><MemoryPhotos photos={archive.photos} accountUid={uid} roomId="a" />{archive.error ? <p role="alert">{archive.error}</p> : null}</>; }
const photo = { storagePath: 'travelMemories/alice/a/op/p', name: '雪景', contentType: 'image/jpeg' };
describe('protected permanent memory photos', () => {
  beforeEach(() => { mocks.listeners.length = 0; mocks.read.mockResolvedValue(new Blob(['photo'])); URL.createObjectURL = vi.fn(() => 'blob:photo'); URL.revokeObjectURL = vi.fn(); });
  it('reads authenticated personal photos and removes them immediately when the account changes', async () => {
    const { rerender } = render(<Photos uid="alice" />);
    await act(async () => mocks.listeners.find((entry) => entry.path.endsWith('/photos')).success({ val: () => ({ p: photo }) }));
    expect(screen.getByRole('img', { name: '雪景' })).toHaveAttribute('src', 'blob:photo');
    expect(mocks.listeners.every((entry) => entry.path.startsWith('travelMemoryArchives/alice/a/'))).toBe(true);
    rerender(<Photos uid="bob" />);
    expect(screen.queryByRole('img')).not.toBeInTheDocument();
    expect(URL.revokeObjectURL).toHaveBeenCalledWith('blob:photo');
  });
  it('clears previews when the archive realtime listener loses permission', async () => {
    render(<Photos uid="alice" />);
    const listener = mocks.listeners.find((entry) => entry.path.endsWith('/photos'));
    await act(async () => listener.success({ val: () => ({ p: photo }) }));
    expect(screen.getByRole('img')).toBeInTheDocument();
    act(() => listener.error(new Error('permission-denied')));
    expect(screen.queryByRole('img')).not.toBeInTheDocument();
    expect(screen.getByRole('alert')).toHaveTextContent('這份回憶暫時無法讀取，請重試。');
    expect(URL.revokeObjectURL).toHaveBeenCalledWith('blob:photo');
  });
  it('offers only personal images from the selected trip as annual photos, ignoring a stale private photo selection', async () => {
    const navigate = vi.fn();
    render(<TravelJournal accountUid="alice" view="memories" route={{ review: '1', year: '2026', highlight: 'a', photo: 'foreign' }}
      journal={{ memories: { a: { title: '海線', startDate: '2026-06-01', archived: true } }, collections: {} }}
      trips={[]} navigate={navigate} />);
    const records = {
      foreign: { ...photo, storagePath: 'travelMemories/bob/a/op/p', name: '其他帳號照片' },
      otherTrip: { ...photo, storagePath: 'travelMemories/alice/b/op/p', name: '其他旅程照片' },
      file: { ...photo, contentType: 'application/pdf', name: '非圖片檔名' },
      own: photo,
      next: { ...photo, storagePath: 'travelMemories/alice/a/op/p2', name: '山景' },
    };
    const listener = mocks.listeners.find(({ path }) => path === 'travelMemoryArchives/alice/a/photos');
    await act(async () => listener.success({ val: () => records }));
    const picker = screen.getByRole('combobox', { name: '年度代表照片' });
    expect(within(picker).getAllByRole('option').map((entry) => entry.value)).toEqual(['own', 'next']);
    expect(picker).toHaveValue('own');
    expect(screen.getByRole('img', { name: '雪景' })).toHaveAttribute('src', 'blob:photo');
    expect(screen.queryByText(/其他帳號照片|其他旅程照片|非圖片檔名/)).not.toBeInTheDocument();
    fireEvent.change(picker, { target: { value: 'next' } });
    expect(navigate).toHaveBeenCalledWith({ photo: 'next' });
    await act(async () => listener.success({ val: () => ({ foreign: records.foreign }) }));
    expect(screen.queryByRole('combobox', { name: '年度代表照片' })).not.toBeInTheDocument();
    expect(screen.queryByRole('img')).not.toBeInTheDocument();
  });
});
