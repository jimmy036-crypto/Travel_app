import React from 'react';
import { act, fireEvent, render, screen, waitFor, within } from '@testing-library/react';
import { beforeEach, expect, it, vi } from 'vitest';
import { CollectionsPage } from './CollectionsPage.jsx';
import { RevisitCollectionSheet } from './RevisitCollectionSheet.jsx';

beforeEach(() => localStorage.clear());
const trip = { a: { title: '京都', visits: { v: { name: '河畔', city: '京都', status: 'visited' } } } };
const incoming = { title: '京都再訪', items: [{ roomId: 'a', visitId: 'v', name: '河畔', city: '京都' }] };
const numbered = (n) => Object.fromEntries(Array.from({ length: n }, (_, i) => [String(i + 1), { name: `地點${i + 1}`, city: '大阪' }]));
const button = (name) => screen.getByRole('button', { name });
const existing = (items = {}) => ({ id: 'art', title: '散步', revision: 3, items });

it('keeps a city with 300 visits searchable and only saves the selected visit', async () => {
  const save = vi.fn().mockResolvedValue({ collection: { revision: 4 } });
  const items = Array.from({ length: 300 }, (_, index) => ({
    name: '海岸', city: '花蓮', tripTitle: `海線第${index + 1}趟`, date: '2026-09-20', roomId: `r${index}`, visitId: 'v',
  }));
  render(<RevisitCollectionSheet accountUid="alice" incoming={{ title: '花蓮', items }} collections={{ art: existing() }} memories={{}} onSave={save} onClose={vi.fn()} isOnline />);
  expect(screen.getAllByRole('checkbox')).toHaveLength(20);
  expect(button('儲存收藏')).toBeDisabled();
  fireEvent.click(button('載入更多再訪地點'));
  expect(screen.getAllByRole('checkbox')).toHaveLength(40);
  fireEvent.click(button('選取目前顯示的地點'));
  expect(screen.getAllByRole('checkbox', { checked: true })).toHaveLength(40);
  fireEvent.click(button('清除選取'));
  fireEvent.change(screen.getByRole('searchbox', { name: '搜尋再訪地點' }), { target: { value: '第300趟' } });
  fireEvent.click(screen.getByRole('checkbox', { name: /海線第300趟.*2026-09-20/ }));
  fireEvent.click(button('儲存收藏'));
  await waitFor(() => expect(save).toHaveBeenCalledOnce());
  expect(Object.values(save.mock.calls[0][0].items)).toEqual([expect.objectContaining({ sourceRoomId: 'r299', sourceVisitId: 'v' })]);
});

it('disables creating another list at the server limit including deleted entries', () => {
  const collections = Object.fromEntries(Array.from({ length: 100 }, (_, i) => [i, { title: `散步 ${i}`, deleted: i !== 0 }]));
  render(<CollectionsPage accountUid="alice" collections={collections} />);
  expect(button('建立主題收藏')).toBeDisabled();
  expect(button('查看收藏')).toBeEnabled();
  expect(screen.getByText(/清單數量已達上限/)).toBeVisible();
});

it('searches the entire 200-place collection, pages by twenty and opens source footprints', () => {
  const onOpenVisit = vi.fn();
  const items = { ...numbered(199), z: { name: '河畔', city: '京都', roomId: 'a', visitId: 'v' } };
  render(<CollectionsPage accountUid="alice" memories={trip} collections={{ art: existing(items) }} selectedCollectionId="art" onOpenVisit={onOpenVisit} />);
  const places = screen.getByRole('list', { name: '收藏地點' });
  expect(within(places).getAllByRole('listitem')).toHaveLength(20);
  for (let size = 40; size <= 200; size += 20) {
    fireEvent.click(button(/載入更多地點/));
    expect(within(places).getAllByRole('listitem')).toHaveLength(size);
  }
  expect(screen.queryByRole('button', { name: /載入更多地點/ })).not.toBeInTheDocument();
  fireEvent.click(button('去過'));
  expect(within(places).getAllByRole('listitem')).toHaveLength(1);
  fireEvent.click(button('查看河畔的足跡'));
  expect(onOpenVisit).toHaveBeenCalledWith('a', 'v');
  fireEvent.click(button('全部'));
  fireEvent.change(screen.getByRole('searchbox', { name: '搜尋收藏地點' }), { target: { value: '京都' } });
  expect(within(places).getAllByRole('listitem')).toHaveLength(1);
  fireEvent.click(button('想去'));
  expect(screen.getByText('找不到符合的收藏地點')).toBeVisible();
});

it('edits one place from the last page without changing the remaining collection', async () => {
  const save = vi.fn().mockResolvedValue({ collection: { revision: 4 } });
  render(<CollectionsPage accountUid="alice" memories={trip} collections={{ art: existing(numbered(25)) }} selectedCollectionId="art" onSave={save} />);
  fireEvent.click(button(/載入更多地點/));
  fireEvent.click(button('編輯地點25'));
  const fields = screen.getAllByLabelText('地點名稱');
  expect(fields).toHaveLength(1);
  fireEvent.change(fields[0], { target: { value: '雨中小巷' } });
  fireEvent.click(button('儲存收藏'));
  await waitFor(() => expect(save).toHaveBeenCalledOnce());
  expect(save.mock.calls[0][0]).toMatchObject({ id: 'art', revision: 3, items: { '25': { name: '雨中小巷' }, '1': { name: '地點1' } } });
  expect(Object.keys(save.mock.calls[0][0].items)).toHaveLength(25);
});

it('can switch away from a full collection and save directly as a wishlist without claiming another visit', async () => {
  const save = vi.fn().mockResolvedValue({ collection: { revision: 4 } });
  const onSaved = vi.fn();
  render(<RevisitCollectionSheet accountUid="alice" incoming={incoming} memories={trip} collections={{ full: { ...existing(numbered(200)), id: 'full', title: '已滿' }, art: existing() }} onSave={save} onSaved={onSaved} onClose={() => {}} isOnline />);
  const picker = screen.getByLabelText('加入哪份收藏');
  fireEvent.change(picker, { target: { value: 'full' } });
  expect(screen.getByText(/200.*換一份/)).toBeVisible();
  expect(button('儲存收藏')).toBeDisabled();
  fireEvent.change(picker, { target: { value: 'art' } });
  fireEvent.click(button('儲存收藏'));
  await waitFor(() => expect(onSaved).toHaveBeenCalledWith('散步'));
  const value = save.mock.calls[0][0];
  expect(value).toMatchObject({ id: 'art', revision: 3 });
  expect(Object.values(value.items)).toEqual([{ name: '河畔', city: '京都', roomId: '', visitId: '', sourceRoomId: 'a', sourceVisitId: 'v' }]);
});

it('rejects duplicate sources and retries on top of the latest collection after a revision conflict', async () => {
  const remote = { ...existing({ remote: { name: '雲端地點', city: '台北' } }), revision: 5 };
  const save = vi.fn().mockRejectedValueOnce(Object.assign(new Error('版本衝突'), { code: 'functions/aborted', details: { current: remote } })).mockResolvedValueOnce({ collection: { revision: 6 } });
  const onSaved = vi.fn();
  const props = { accountUid: 'alice', incoming, memories: trip, onSave: save, onSaved, onClose: vi.fn(), isOnline: true };
  const { rerender } = render(<RevisitCollectionSheet {...props} collections={{ art: existing({ old: { name: '河畔', sourceRoomId: 'a', sourceVisitId: 'v' } }) }} />);
  fireEvent.change(screen.getByLabelText('加入哪份收藏'), { target: { value: 'art' } });
  expect(button('儲存收藏')).toBeDisabled();
  expect(screen.getByText(/已在這份收藏/)).toBeVisible();
  rerender(<RevisitCollectionSheet {...props} collections={{ art: existing() }} />);
  fireEvent.click(button('儲存收藏'));
  await screen.findByRole('alert');
  expect(onSaved).not.toHaveBeenCalled();
  fireEvent.click(button('儲存收藏'));
  await waitFor(() => expect(onSaved).toHaveBeenCalledOnce());
  expect(save.mock.lastCall[0]).toMatchObject({ revision: 5, items: { remote: { name: '雲端地點' } } });
});

it('restores new-list choices after closing, and keeps an offline draft for the same account and place only', () => {
  const props = { accountUid: 'alice', incoming, memories: trip, collections: {}, onSave: vi.fn(), onClose: vi.fn(), onSaved: vi.fn(), isOnline: false };
  const view = render(<RevisitCollectionSheet {...props} />);
  fireEvent.change(screen.getByLabelText('收藏主題'), { target: { value: '雨天散步' } });
  expect(button('儲存收藏')).toBeDisabled();
  fireEvent.click(button('取消'));
  fireEvent.click(button('保留草稿並關閉'));
  view.unmount();
  const second = render(<RevisitCollectionSheet {...props} />);
  expect(screen.getByLabelText('收藏主題')).toHaveValue('雨天散步');
  second.rerender(<RevisitCollectionSheet {...props} accountUid="bob" />);
  expect(screen.getByLabelText('收藏主題')).toHaveValue('京都再訪');
});

it('does not dismiss a different account’s sheet when an earlier save finishes', async () => {
  let acknowledge;
  const onClose = vi.fn(), onSaved = vi.fn();
  const props = { accountUid: 'alice', incoming, collections: {}, memories: {}, onSave: () => new Promise((resolve) => { acknowledge = resolve; }), onClose, onSaved, isOnline: true };
  const view = render(<RevisitCollectionSheet {...props} />);
  fireEvent.click(button('儲存收藏'));
  view.rerender(<RevisitCollectionSheet {...props} accountUid="bob" />);
  await act(async () => { acknowledge({ collection: { revision: 1 } }); });
  expect(onSaved).not.toHaveBeenCalled();
  expect(onClose).not.toHaveBeenCalled();
});

it('can choose an existing list when the account cannot create another collection', async () => {
  const collections = Object.fromEntries(Array.from({length:100}, (_, i) => [`list${i}`, {title: `清單${i}`, revision: 2}]));
  render(<RevisitCollectionSheet accountUid="alice" incoming={incoming} collections={collections} memories={{}} onSave={vi.fn()} onSaved={vi.fn()} onClose={vi.fn()} isOnline />);
  const select = screen.getByLabelText('加入哪份收藏');
  fireEvent.change(select, {target:{value:'new'}});
  expect(button('儲存收藏')).toBeDisabled();
  expect(screen.getByText(/清單數量.*上限/)).toBeVisible();
  fireEvent.change(select, {target:{value:'list0'}});
  expect(button('儲存收藏')).toBeEnabled();
});

it('saves a new city selection directly and uses the already visited name only as a source', async () => {
  const save = vi.fn().mockResolvedValue({ collection: { title: '京都的春天', revision: 1 } });
  const onSaved = vi.fn();
  render(<RevisitCollectionSheet accountUid="alice" incoming={{ title:'京都', items:[...incoming.items, { name:'庭園', city:'京都', roomId:'a', visitId:'q' }] }} collections={{}} memories={trip} onSave={save} onSaved={onSaved} onClose={vi.fn()} isOnline />);
  fireEvent.change(screen.getByLabelText('收藏主題'), { target: { value:'京都的春天' } });
  fireEvent.click(screen.getByRole('checkbox', { name:'庭園' }));
  fireEvent.click(button('儲存收藏'));
  await waitFor(() => expect(onSaved).toHaveBeenCalledWith('京都的春天'));
  expect(save.mock.calls[0][0]).toMatchObject({ title: '京都的春天', revision: 0, deleted: false });
  expect(Object.values(save.mock.calls[0][0].items)).toEqual([{ name:'河畔', city:'京都', roomId:'', visitId:'', sourceRoomId:'a', sourceVisitId:'v' }]);
});


it('separates a newly linked visit from its original footprint and hides invalid source links', () => {
  const open = vi.fn();
  const items = {
    linked: { name: '河畔', sourceRoomId:'a', sourceVisitId:'v', roomId:'b', visitId:'new' },
    stale: { name: '待確認庭園', sourceRoomId:'c', sourceVisitId:'miss' },
    manual: { name:'手動加入的車站', city:'台北' },
  };
  render(<CollectionsPage accountUid="alice" memories={{...trip, b:{visits:{new:{status:'visited'}}}, c:{visits:{miss:{status:'missed'}}}}} collections={{art:existing(items)}} selectedCollectionId="art" onOpenVisit={open} />);
  fireEvent.click(button('查看河畔的足跡'));
  fireEvent.click(button('查看河畔的原始足跡'));
  expect(open.mock.calls).toEqual([['b', 'new'], ['a', 'v']]);
  expect(screen.queryByRole('button', {name:'查看待確認庭園的足跡'})).not.toBeInTheDocument();
  expect(screen.getByText('手動加入的車站')).toBeVisible();
  expect(button('編輯手動加入的車站')).toBeEnabled();
});

it('previews the first three places but searches locations beyond the preview', () => {
  render(<CollectionsPage accountUid="alice" collections={{ art: existing({ one:{name:'書店'}, two:{name:'寺院'}, three:{name:'公園'}, four:{name:'車站',city:'奈良'} }), night:{ id:'night', title:'夜景', revision:1 } }} onSave={vi.fn()} />);
  const first = screen.getByText('散步').closest('article');
  expect(first).toHaveTextContent('書店、寺院、公園');
  expect(first).not.toHaveTextContent('車站');
  fireEvent.change(screen.getByLabelText('搜尋收藏清單'), {target:{value:'奈良'}});
  expect(screen.getAllByRole('article')).toHaveLength(1);
  expect(screen.getByRole('article')).toHaveTextContent('散步');
});

it('uses one searchable visit picker with 350 confirmed visits for linking an item or adding a new one', async () => {
  const save = vi.fn().mockResolvedValue({ collection:{revision:4} });
  const visits = Object.fromEntries(Array.from({length:350}, (_, i) => [`v${i+1}`, {name:`車站${i+1}`, city:'台南', status:'visited'}]));
  render(<CollectionsPage accountUid="alice" memories={{r:{title:'府城散步',visits}}} collections={{art:existing({ stop:{name:'車站', city:'台南'} })}} onSave={save} />);
  fireEvent.click(button('編輯收藏'));
  expect(screen.queryAllByRole('option')).toHaveLength(0);
  const trigger = button('車站的收藏到訪');
  trigger.focus();
  fireEvent.click(trigger);
  const chooser = screen.getByRole('dialog', {name:'選擇到訪紀錄'});
  const search = within(chooser).getByRole('searchbox', {name:'搜尋到訪紀錄'});
  expect(search).toHaveFocus();
  const results = within(chooser).getByRole('list',{name:'符合的到訪紀錄'});
  expect(within(results).getAllByRole('listitem')).toHaveLength(20);
  fireEvent.click(within(chooser).getByRole('button',{name:'載入更多到訪'}));
  expect(within(results).getAllByRole('listitem')).toHaveLength(40);
  fireEvent.change(search, {target:{value:'站350'}});
  fireEvent.click(within(results).getByRole('button',{name:/車站350.*府城散步/}));
  expect(screen.queryByRole('dialog',{name:'選擇到訪紀錄'})).not.toBeInTheDocument();
  expect(trigger).toHaveFocus();
  fireEvent.click(button('或從去過的地方選擇'));
  const next = screen.getByRole('dialog',{name:'選擇到訪紀錄'});
  fireEvent.change(within(next).getByRole('searchbox'), {target:{value:'站314'}});
  fireEvent.click(within(next).getByRole('button',{name:/車站314.*府城散步/}));
  fireEvent.click(button('儲存收藏'));
  await waitFor(() => expect(save).toHaveBeenCalledOnce());
  expect(Object.values(save.mock.calls[0][0].items).map((item)=>item.visitId).sort()).toEqual(['v314','v350']);
});

it('mounts wishlist suggestions only when opened and reveals them twenty at a time', async () => {
  const visits = Object.fromEntries(Array.from({length:320}, (_, i) => [`v${i}`, {name:`想去${i}`, city:'台南', status:'wishlist'}]));
  render(<CollectionsPage accountUid="alice" memories={{r:{title:'府城',visits}}} onSave={vi.fn()} />);
  expect(screen.queryByText('想去0 · 府城')).not.toBeInTheDocument();
  fireEvent.click(screen.getByText(/旅行中留待下次（/));
  const region = await screen.findByRole('region',{name:'旅行中留待下次的地方'});
  expect(within(region).getAllByRole('listitem')).toHaveLength(20);
  fireEvent.click(button('載入更多待收藏地點'));
  expect(within(region).getAllByRole('listitem')).toHaveLength(40);
  fireEvent.click(screen.getByText(/旅行中留待下次（/));
  await waitFor(() => expect(screen.queryByText('想去0 · 府城')).not.toBeInTheDocument());
});
