import React, { useState } from 'react';
import { fireEvent, render, screen, within } from '@testing-library/react';
import { expect, it, vi } from 'vitest';
import { FootprintsPage } from './FootprintsPage.jsx';
vi.mock('./FootprintsMap.jsx', () => ({ default: ({ points }) => <div aria-label="測試地圖">{points.length}</div> }));

const kyoto = { cityId: 'kyoto', city: '京都', country: '日本', cityLat: 35, cityLng: 135 };
function Fixture({ initialRoute, ...props }) {
  const [route, setRoute] = useState(initialRoute || {});
  return <FootprintsPage {...props} route={route} onRoute={(patch) => setRoute((old) => ({ ...old, ...patch }))} />;
}

it('opens a city-only trip for optional detail without inventing attractions', () => {
  const edit = vi.fn(); const open = vi.fn();
  render(<Fixture memories={{ a: { roomId: 'a', title: '京都散步', startDate: '2026-04-12', endDate: '2026-04-17', cities: { kyoto } } }} onEdit={edit} onOpenMemory={open} onCollectCity={vi.fn()} />);
  const city = screen.getByRole('button', { name: '京都 · 1 趟旅行' });
  expect(screen.queryByRole('heading', { name: '京都散步' })).not.toBeInTheDocument();
  fireEvent.click(city);
  expect(screen.getByRole('heading', { name: '京都散步' })).toBeInTheDocument();
  expect(screen.getByText('城市已留下，景點可以慢慢補。')).toBeInTheDocument();
  fireEvent.click(screen.getByRole('button', { name: '補上景點' }));
  expect(edit).toHaveBeenCalledWith('a', 'visits');
  fireEvent.click(screen.getByRole('button', { name: '重溫這趟旅行' }));
  expect(open).toHaveBeenCalledWith('a');
});

it('starts with three cities and includes later pages without mounting every place or travel photo', () => {
  const recent = Object.fromEntries(Array.from({ length: 6 }, (_, i) => ['r' + i, {
    title: '旅行' + i, startDate: '2026-05-0' + (i + 1),
    cities: { [i]: { ...kyoto, cityId: 'c' + i, city: '城市' + i } },
    visits: Object.fromEntries(Array.from({ length: 45 }, (_, j) => [j, { ...kyoto, cityId: 'c' + i, city: '城市' + i, name: '景點' + j, status: 'visited' }])),
  }]));
  const photos = vi.fn(() => null);
  render(<Fixture memories={recent} renderPhotos={photos} />);
  const cityList = screen.getByRole('list', { name: '最近三座到訪城市' });
  expect(within(cityList).getAllByRole('button')).toHaveLength(3);
  expect(within(cityList).getAllByRole('button')[0]).toHaveTextContent('城市5');
  fireEvent.click(screen.getByRole('button', { name: /全部地點/ }));
  const results = screen.getByRole('list', { name: '全部地點' });
  expect(within(results).getAllByRole('button')).toHaveLength(20);
  const first = within(results).getAllByRole('button')[0].getAttribute('aria-label');
  fireEvent.click(screen.getByRole('button', { name: '下一頁' }));
  expect(within(results).getAllByRole('button')).toHaveLength(20);
  expect(within(results).getAllByRole('button')[0]).not.toHaveAccessibleName(first);
  expect(photos).not.toHaveBeenCalled();
});

it('searches shared place names across visits and opens the exact source record and its photos', () => {
  const memories = { winter: { title: '冬旅', visits: { a: { ...kyoto, name: '美術館', date: '2025-12-02', status: 'visited' } } },
    summer: { title: '夏旅', visits: { a: { ...kyoto, name: '美術館', date: '2026-08-03', status: 'visited' } } } };
  const photos = vi.fn(() => null); const collect = vi.fn(); const open = vi.fn();
  render(<Fixture memories={memories} renderPhotos={photos} onCollectVisit={collect} onOpenMemory={open} />);
  fireEvent.change(screen.getByRole('searchbox', { name: '搜尋足跡' }), { target: { value: '美術館' } });
  expect(screen.getByRole('button', { name: '美術館 · 夏旅 · 2026-08-03' })).toBeInTheDocument();
  fireEvent.click(screen.getByRole('button', { name: '美術館 · 冬旅 · 2025-12-02' }));
  expect(photos).toHaveBeenCalledWith('winter', [expect.objectContaining({ visitId: 'a' })]);
  fireEvent.click(screen.getByRole('button', { name: '收藏這個地點' }));
  expect(collect).toHaveBeenCalledWith(expect.objectContaining({ roomId: 'winter', visitId: 'a' }));
  fireEvent.click(screen.getByRole('button', { name: '重溫這趟旅行' }));
  expect(open).toHaveBeenCalledWith('winter');
  fireEvent.click(screen.getByRole('button', { name: '返回足跡清單' }));
  expect(screen.getByRole('searchbox')).toHaveValue('美術館');
});

it('lists confirmed places with no city or coordinates in 待整理, and allows correction', () => {
  const onEdit = vi.fn();
  render(<Fixture onEdit={onEdit} memories={{ r: { title: '北遊', visits: { v: { name: '路邊書店', status: 'visited' }, u: { name: '未去車站', status: 'missed' } } } }} />);
  fireEvent.click(screen.getByRole('button', { name: '待整理' }));
  expect(screen.queryByText('未去車站')).not.toBeInTheDocument();
  fireEvent.click(screen.getByRole('button', { name: '路邊書店 · 北遊' }));
  fireEvent.click(screen.getByRole('button', { name: '整理地點' }));
  expect(onEdit).toHaveBeenCalledWith('r', 'visits', 'v');
});
