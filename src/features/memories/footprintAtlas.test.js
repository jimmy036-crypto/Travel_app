import { describe, expect, it } from 'vitest';
import { atlasCoordinates, atlasPage, atlasResults, buildFootprintAtlas, clusterAtlasPoints } from './footprintAtlas.js';

const city = { cityId: 'kyoto', city: '京都', country: '日本', cityLat: 35, cityLng: 135 };

describe('footprint atlas', () => {
  it('sorts by most recent visit, identifies records by trip and visit, and never creates a place from a city', () => {
    const { cities, places, byVisit, unassigned } = buildFootprintAtlas({
      one: { title: '冬旅', startDate: '2024-12-01', visits: { a: { ...city, status: 'visited', date: '2024-12-02', name: '美術館' } } },
      two: { title: '夏旅', startDate: '2025-07-01', visits: {
        a: { ...city, status: 'visited', date: '2025-07-02', name: '美術館', lat: 35.12, lng: 135.1 },
        b: { name: '海灘', city: '', status: 'visited' },
        c: { name: '車站', status: 'wishlist' },
      } },
      three: { title: '另一個京都', startDate: '2025-07-01', cities: { other: { city: '京都', country: '美國', cityId: 'other', cityLat: 30, cityLng: -90 } } },
    });
    expect(cities.map((c) => [c.id, c.latest])).toEqual([['kyoto', '2025-07-02'], ['other', '2025-07-01']]);
    expect(places).toHaveLength(3);
    expect(cities[0].places.map((p) => p.tripTitle)).toEqual(['夏旅', '冬旅']);
    expect(atlasCoordinates(byVisit.get(JSON.stringify(['one', 'a'])))).toBeNull();
    expect(atlasCoordinates(cities[0].places[0])).toEqual([35.12, 135.1]);
    expect(unassigned.map((p) => p.label)).toEqual(['海灘']);
    expect(atlasResults({ places }, null, 'places', '夏旅 ２０２５／０７／０２').map((item) => item.name)).toEqual(['美術館']);
  });
  it('paginates 500 data points and handles out-of-range routes', () => {
    const items = Array.from({ length: 500 }, (_, i) => i);
    expect(atlasPage(items, '2')).toMatchObject({ page: 2, count: 25, total: 500, items: items.slice(20, 40) });
    expect(atlasPage(items, 'Infinity').page).toBe(25);
    expect(atlasPage(items, 'broken').page).toBe(1);
    expect(atlasPage([], '5')).toMatchObject({ page: 1, count: 0, items: [] });
  });
  it('groups overlapping screen coordinates even on opposite sides of a bucket boundary', () => {
    const points = [[51, 51], [52, 52], [160, 160], [160, 160]].map((position, key) => ({ item: { key }, position }));
    const grouped = clusterAtlasPoints(points, ([x, y]) => ({ x, y }));
    expect(grouped.map((g) => g.points.map((p) => p.item.key))).toEqual([[0, 1], [2, 3]]);
  });
});
