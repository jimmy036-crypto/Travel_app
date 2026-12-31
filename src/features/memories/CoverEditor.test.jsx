import React from 'react';
import { fireEvent, render, screen, waitFor } from '@testing-library/react';
import { describe, expect, it, vi } from 'vitest';
import { CoverEditor } from './CoverEditor.jsx';
import { coverArt } from './coverArt.js';

vi.mock('./MemoryPhotos.jsx', () => ({ MemoryPhotos: () => null }));

const defaults = {
  accountUid: 'alice', memory: { roomId: 'trip', title: '海邊' },
  archive: {}, suggestion: coverArt[0], cover: { kind: 'auto', revision: 2 }, isOnline: true,
};
const saveButton = () => screen.getByRole('button', { name: '儲存封面' });

describe('personal memory cover editor', () => {
  it('blocks offline and stale saves and lets the user discard edits', () => {
    const props = { ...defaults, onSave: vi.fn(), onSaved: vi.fn(), onCancel: vi.fn() };
    const { rerender } = render(<CoverEditor {...props} isOnline={false} />);
    expect(saveButton()).toBeDisabled();
    expect(screen.getByRole('alert')).toHaveTextContent('連線後');
    rerender(<CoverEditor {...props} />);
    expect(saveButton()).toBeEnabled();
    fireEvent.change(screen.getByRole('slider'), { target: { value: '1.5' } });
    rerender(<CoverEditor {...props} cover={{ kind: 'auto', revision: 3 }} />);
    expect(saveButton()).toBeDisabled();
    expect(screen.getByRole('alert')).toHaveTextContent('封面已更新');
    fireEvent.click(screen.getByRole('button', { name: '取消' }));
    expect(props.onCancel).toHaveBeenCalledTimes(1);
    expect(props.onSave).not.toHaveBeenCalled();
    expect(props.onSaved).not.toHaveBeenCalled();
  });

  it('retains the crop after a failed save and retries with only the archive ID and crop', async () => {
    const photo = { storagePath: 'travelMemories/alice/trip/op/sea', contentType: 'image/jpeg' };
    const archive = { summary: { coverPhoto: photo }, photos: { sea: photo } };
    const onSave = vi.fn().mockRejectedValueOnce(new Error('請再試一次')).mockResolvedValue({});
    const onSaved = vi.fn();
    render(<CoverEditor {...defaults} archive={archive} onSave={onSave} onSaved={onSaved} onCancel={vi.fn()} />);
    fireEvent.change(screen.getByRole('slider', { name: '封面縮放' }), { target: { value: '1.75' } });
    fireEvent.click(saveButton());
    expect(await screen.findByRole('alert')).toHaveTextContent('請再試一次');
    expect(onSaved).not.toHaveBeenCalled();
    expect(screen.getByRole('slider')).toHaveAttribute('aria-valuetext', '175%');
    fireEvent.click(saveButton());
    await waitFor(() => expect(onSaved).toHaveBeenCalledTimes(1));
    const payload = { roomId: 'trip', revision: 2, kind: 'archive', photoId: 'sea', x: 50, y: 50, zoom: 1.75 };
    expect(onSave.mock.calls).toStrictEqual([[payload], [payload]]);
  });
});
