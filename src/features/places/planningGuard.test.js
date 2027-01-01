import { expect, it } from 'vitest';
import { checkDays, normalizeItinerary, pendingMatches } from './planningGuard.js';
import { collectionPlace } from './plannerModel.js';

const meta = { startDate: '2030-04-01', endDate: '2030-04-02' };
const raw = { 'Day 1': [{ id: 'a', time: '10:00' }], 'Day 2': [{ id: 'b', time: '12:00' }], 'Day 3': [{ id: 'c', time: '17:35' }] };

it('folds a shortened trip once and removes orphan paths only when saving the last day', () => {
  const itinerary = normalizeItinerary(raw, meta);
  expect(itinerary['Day 2'].map((stop) => stop.id)).toEqual(['b', 'c']);
  expect(raw['Day 2']).toHaveLength(1);
  expect(checkDays(raw, { 'Day 2': [] }, { meta, itinerary })).toEqual(['Day 3']);
  expect(checkDays(raw, { 'Day 1': [] }, { meta, itinerary })).toEqual([]);
  const newer = { ...raw, 'Day 3': [{ id: 'c', time: '17:36' }] };
  expect(() => checkDays(newer, { 'Day 2': [] }, { meta, itinerary })).toThrow('已更新');
  expect(checkDays(newer, { 'Day 1': [] }, { meta, itinerary })).toEqual([]);
});

it('compares original shared data without temporary blob URLs or hydration defaults', () => {
  const before = { 'Day 1': [{ id: 'a', placePhoto: { storagePath: 'p', url: '' } }] };
  const hydrated = { 'Day 1': [{ id: 'a', placePhoto: { storagePath: 'p', url: 'blob:a' }, resources: [] }] };
  expect(checkDays(before, hydrated, { meta, itinerary: hydrated })).toEqual([]);
  before['Day 1'][0].placePhoto.storagePath = 'changed';
  expect(() => checkDays(before, hydrated, { meta, itinerary: hydrated })).toThrow('已更新');
});

it('does not copy old coordinates from a re-linked collection or mismatched visited name or city', () => {
  const memories = { old: { visits: { a: { name: '奶茶', city: '台北', lat: 25, lng: 121 } } },
    current: { visits: { b: { name: '咖啡', city: '高雄', lat: 23, lng: 120 } } } };
  const item = { name: '咖啡', city: '高雄', roomId: 'current', visitId: 'b', sourceRoomId: 'old', sourceVisitId: 'a' };
  expect(collectionPlace(item, memories)).toMatchObject({ lat: 23, lng: 120 });
  for (const patch of [{ name: '奶茶' }, { city: '台北' }, { visitId: 'missing' }]) {
    expect(collectionPlace({ ...item, ...patch }, memories)).not.toHaveProperty('lat');
  }
});

it('rejects queue entries already consumed or replaced but tolerates another vote', () => {
  const item = { id: 'a', name: '餐廳' };
  expect(pendingMatches({}, { a: null }, { a: item })).toBe(false);
  expect(pendingMatches({ a: { ...item, name: '公園' } }, { a: null }, { a: item })).toBe(false);
  expect(pendingMatches({ a: { ...item, votes: { b: true } } }, { a: null }, { a: item })).toBe(true);
});
