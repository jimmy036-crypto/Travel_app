import React from 'react';
import { fireEvent, render, screen, waitFor, within } from '@testing-library/react';
import { expect, it, vi } from 'vitest';
import FootprintsMap from './FootprintsMap.jsx';

// JSDOM renders SVG elements but omits the legacy capability check used by Leaflet.
vi.hoisted(() => { SVGSVGElement.prototype.createSVGRect ??= () => ({}); });

const point = (key, tripTitle, date) => ({
  item: { key, kind: 'place', label: '美術館', tripTitle, latest: date },
  position: [35.01, 135.76],
});

it('offers a keyboard-accessible list for coincident visits and preserves their identities', async () => {
  vi.spyOn(HTMLElement.prototype, 'clientWidth', 'get').mockReturnValue(375);
  vi.spyOn(HTMLElement.prototype, 'clientHeight', 'get').mockReturnValue(260);
  const points = [point('a', '夏旅', '2026-08-09'), point('b', '冬旅', '2025-12-03')];
  const choose = vi.fn();
  render(<FootprintsMap points={points} kind="place" onSelect={choose} />);
  const marker = await screen.findByRole('button', { name: '2 筆到訪，展開' });
  fireEvent.keyDown(marker, { key: 'Enter' });
  const menu = screen.getByRole('region', { name: '同一位置的到訪' });
  expect(within(menu).getByRole('heading')).toHaveFocus();
  fireEvent.keyDown(menu, { key: 'Escape' });
  expect(screen.queryByRole('region', { name: '同一位置的到訪' })).not.toBeInTheDocument();
  expect(marker).toHaveFocus();
  fireEvent.keyDown(marker, { key: ' ' });
  fireEvent.click(screen.getByRole('button', { name: '美術館 · 冬旅 · 2025-12-03' }));
  expect(choose).toHaveBeenCalledWith(points[1].item);
});

it('keeps the list available offline or after a tile error', async () => {
  vi.spyOn(HTMLElement.prototype, 'clientWidth', 'get').mockReturnValue(375);
  vi.spyOn(HTMLElement.prototype, 'clientHeight', 'get').mockReturnValue(260);
  const points = [point('a', '夏旅', '2026-08-09')];
  const { container, rerender } = render(<FootprintsMap points={points} kind="place" isOnline={false} onSelect={vi.fn()} />);
  expect(screen.getByRole('status')).toHaveTextContent('目前離線');
  expect(screen.getByTestId('footprints-map')).toBeInTheDocument();
  await waitFor(() => expect(container.querySelector('path.atlas-land-shape')).not.toBeNull());
  expect(container.querySelector('img.leaflet-tile')).toBeNull();
  rerender(<FootprintsMap points={points} kind="place" isOnline onSelect={vi.fn()} />);
  await waitFor(() => expect(container.querySelector('img.leaflet-tile')).not.toBeNull());
  fireEvent.error(container.querySelector('img.leaflet-tile'));
  expect(screen.getByRole('status')).toHaveTextContent('街道底圖暫時無法載入');
  fireEvent.click(screen.getByRole('button', { name: '重試底圖' }));
  expect(screen.queryByRole('status')).not.toBeInTheDocument();
});
