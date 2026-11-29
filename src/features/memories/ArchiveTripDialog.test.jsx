import React from 'react';
import { act, fireEvent, render, screen, waitFor } from '@testing-library/react';
import { expect, it, vi } from 'vitest';
import { ArchiveTripDialog } from './ArchiveTripDialog.jsx';

const trip = { roomId: 'a', title: '七天散步' };
const button = (name) => screen.getByRole('button', { name });
const note = () => screen.getByRole('textbox', { name: /一句旅行感想/ });

function setup(overrides = {}) {
  const props = {
    trip,
    isOnline: true,
    onArchive: vi.fn(async ({ note }) => ({ memory: { roomId: trip.roomId, title: trip.title, note, archived: true, revision: 1 } })),
    onPreserve: vi.fn(async () => ({ summary: { state: 'queued', total: 2, saved: 0 } })),
    onView: vi.fn(), onEdit: vi.fn(), onClose: vi.fn(), ...overrides,
  };
  const view = render(<ArchiveTripDialog {...props} />);
  return { props, update: (changes) => view.rerender(<ArchiveTripDialog {...props} {...changes} />) };
}

it('archives in one click without requiring a story or claiming visited places', async () => {
  const { props, update } = setup();
  expect(note()).toHaveValue('');
  fireEvent.click(button('收好這趟旅行'));
  expect(await screen.findByRole('heading', { name: '回憶已收好' })).toHaveFocus();
  expect(props.onArchive).toHaveBeenCalledExactlyOnceWith({ memory: undefined, note: '' });
  await screen.findByText(/照片保存中/);
  update({ memory: { roomId: 'a', revision: 1, note: '' } });
  fireEvent.click(button('查看回憶'));
  expect(props.onView).toHaveBeenCalledWith('a');
});

it('holds the receipt until the write succeeds, then shows the note while photo copying is pending', async () => {
  let finishWrite, finishPreservation;
  const { props, update } = setup({
    onArchive: vi.fn(() => new Promise((resolve) => { finishWrite = resolve; })),
    onPreserve: () => new Promise((resolve) => { finishPreservation = resolve; }),
  });
  fireEvent.change(note(), { target: { value: '下雨也想再走一次。' } });
  fireEvent.click(button('收好這趟旅行'));
  fireEvent.click(button('收好這趟旅行'));
  expect(props.onArchive).toHaveBeenCalledOnce();
  expect(screen.queryByText('回憶已收好')).not.toBeInTheDocument();
  await act(async () => { finishWrite({ memory: { roomId: 'a', revision: 1, title: trip.title, note: '下雨也想再走一次。' } }); });
  expect(screen.getByRole('heading', { name: '回憶已收好' })).toHaveFocus();
  expect(screen.getByText('下雨也想再走一次。')).toBeVisible();
  expect(screen.queryByText('已永久保存')).not.toBeInTheDocument();
  await act(async () => { finishPreservation({ summary: { state: 'complete', saved: 1, total: 1 } }); });
  expect(screen.getByText('已永久保存')).toBeVisible();
  update({ memory: { roomId: 'a', revision: 1, note: '下雨也想再走一次。' } });
  fireEvent.click(button('補上足跡'));
  expect(props.onEdit).toHaveBeenCalledWith('a');
});

it('keeps a failed note on screen and lets it be retried after reconnecting', async () => {
  const onArchive = vi.fn().mockRejectedValueOnce(new Error('網路中斷')).mockResolvedValue({ memory: { note: '第二天的日落' } });
  const { update, props } = setup({ onArchive });
  fireEvent.change(note(), { target: { value: '第二天的日落' } });
  fireEvent.click(button('收好這趟旅行'));
  expect(await screen.findByRole('alert')).toHaveTextContent('網路中斷');
  expect(note()).toHaveValue('第二天的日落');
  expect(props.onPreserve).not.toHaveBeenCalled();
  update({ isOnline: false });
  expect(button('收好這趟旅行')).toBeDisabled();
  update({ isOnline: true });
  fireEvent.click(button('收好這趟旅行'));
  expect(await screen.findByText('回憶已收好')).toBeVisible();
});

it('keeps newer memory fields and asks before replacing a note another device changed', async () => {
  const first = { revision: 1, note: '第一天' };
  const remote = { revision: 2, note: '雲端的內容', cities: { kyoto: { city: '京都' } } };
  const { update, props } = setup({ memory: first });
  expect(note()).toHaveValue('第一天');
  fireEvent.change(note(), { target: { value: '我的感想' } });
  update({ memory: remote });
  expect(note()).toHaveValue('我的感想');
  expect(button('收好這趟旅行')).toBeDisabled();
  expect(screen.getByText('雲端的內容')).toBeVisible();
  fireEvent.click(button('使用我的感想'));
  fireEvent.click(button('收好這趟旅行'));
  await waitFor(() => expect(props.onArchive).toHaveBeenCalledExactlyOnceWith({ memory: remote, note: '我的感想' }));
});

it('lets the server conflict be resolved before the realtime subscription catches up', async () => {
  const remote = { revision: 2, note: '雲端的內容', visits: { stop: {} } };
  const onArchive = vi.fn().mockRejectedValueOnce(Object.assign(new Error('另一台裝置已更新'), { code: 'functions/aborted', details: { current: remote } }))
    .mockResolvedValueOnce({ memory: remote });
  setup({ onArchive, memory: { revision: 1, note: '原本' } });
  fireEvent.change(note(), { target: { value: '我的感想' } });
  fireEvent.click(button('收好這趟旅行'));
  fireEvent.click(await screen.findByRole('button', { name: '保留雲端感想' }));
  expect(note()).toHaveValue('雲端的內容');
  fireEvent.click(button('收好這趟旅行'));
  expect(await screen.findByText('回憶已收好')).toBeVisible();
  expect(onArchive).toHaveBeenLastCalledWith({ memory: remote, note: '雲端的內容' });
});

it('preserves the success receipt when requesting a photo copy fails', async () => {
  setup({ onPreserve: async () => { throw new Error('連線失敗'); } });
  fireEvent.click(button('收好這趟旅行'));
  expect(await screen.findByRole('alert')).toHaveTextContent('查看回憶');
  expect(screen.getByRole('heading', { name: '回憶已收好' })).toBeVisible();
  expect(screen.queryByText('已永久保存')).not.toBeInTheDocument();
});

it('updates the open receipt when the photo worker finishes', async () => {
  const { update } = setup();
  fireEvent.click(button('收好這趟旅行'));
  expect(await screen.findByText(/照片保存中/)).toBeVisible();
  update({ summary: { state: 'complete', saved: 2, total: 2 } });
  expect(screen.getByText('已永久保存')).toBeVisible();
});

it.each(['Escape', '背景', '取消'])('retains a typed quick note when dismissing via %s', (method) => {
  const { props } = setup();
  fireEvent.change(note(), { target: { value: '雨中的橋' } });
  if (method === 'Escape') fireEvent.keyDown(document, { key: 'Escape' });
  if (method === '背景') fireEvent.mouseDown(screen.getByTestId('archive-trip-dialog'));
  if (method === '取消') fireEvent.click(button('取消'));
  expect(props.onClose).not.toHaveBeenCalled();
  expect(screen.getByRole('dialog', { name: '放棄這段感想？' })).toBeVisible();
  fireEvent.click(button('繼續寫'));
  expect(note()).toHaveValue('雨中的橋');
  fireEvent.click(button('取消'));
  fireEvent.click(button('放棄感想'));
  expect(props.onClose).toHaveBeenCalledOnce();
  expect(props.onArchive).not.toHaveBeenCalled();
});

it('closes unchanged notes directly and protects an unsaved note from browser unload', () => {
  const { props } = setup({ memory: { revision: 1, note: '原來這句' } });
  fireEvent.change(note(), { target: { value: '改成這句' } });
  const unload = new Event('beforeunload', { cancelable: true });
  window.dispatchEvent(unload);
  expect(unload.defaultPrevented).toBe(true);
  fireEvent.change(note(), { target: { value: '原來這句' } });
  const cleanUnload = new Event('beforeunload', { cancelable: true });
  window.dispatchEvent(cleanUnload);
  expect(cleanUnload.defaultPrevented).toBe(false);
  fireEvent.click(button('取消'));
  expect(props.onClose).toHaveBeenCalledOnce();
});

it('enables receipt navigation only while the listener has the confirmed room and revision', async () => {
  const onRetry = vi.fn();
  const confirmed = { roomId: 'a', revision: 4, note: '已儲存' };
  const { props, update } = setup({ onArchive: async () => ({ memory: confirmed }), onRetry });
  fireEvent.click(button('收好這趟旅行'));
  expect(await screen.findByRole('heading', { name: '回憶已收好' })).toBeVisible();
  expect(button('完成')).toBeEnabled();
  for (const memory of [undefined, { roomId: 'other', revision: 5 }, { roomId: 'a', revision: 3 }]) {
    update({ memory });
    expect(button('查看回憶')).toBeDisabled();
    expect(button('補上足跡')).toBeDisabled();
    expect(screen.getByText(/正在同步回憶清單/)).toBeVisible();
  }
  update({ loadError: '暫時無法讀取', memory: confirmed });
  expect(button('查看回憶')).toBeDisabled();
  fireEvent.click(button('重新載入回憶'));
  expect(onRetry).toHaveBeenCalledOnce();
  update({ memory: confirmed });
  expect(button('補上足跡')).toBeEnabled();
  update({ memory: { ...confirmed, revision: 5 } });
  fireEvent.click(button('查看回憶'));
  expect(props.onView).toHaveBeenCalledWith('a');
  update({ memory: undefined });
  expect(button('查看回憶')).toBeDisabled();
  expect(button('補上足跡')).toBeDisabled();
  expect(button('完成')).toBeEnabled();
});
