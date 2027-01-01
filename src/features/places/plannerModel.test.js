import { describe, expect, it } from 'vitest';
import {
  applyPendingChanges, collectionPlace, insertPlaces, returnedPlace,
  samePlace, scheduledOn, scheduledPlace,
} from './plannerModel.js';

const days = {
  'Day 1': [
    { id: 'hotel', name: '飯店', time: '09:30', stayTime: '60' },
    { id: 'lunch', name: '午餐', time: '12:30', stayTime: '30', timeLocked: true },
  ],
  'Day 2': [{ id: 'museum', place_id: 'museum-1', name: '美術館', time: '16:00' }],
};

describe('shared waiting list', () => {
  it('inserts a batch without rescheduling surrounding reservations or mutating the source', () => {
    const group = ['早餐', '公園'].map((name) => scheduledPlace({ name }));
    const before = insertPlaces(days['Day 1'], group, '-lunch', '60');
    expect(before.map((item) => [item.name, item.time, item.stayTime])).toEqual([
      ['飯店', '09:30', '60'], ['早餐', '', '60'], ['公園', '', '60'], ['午餐', '12:30', '30'],
    ]);
    expect(insertPlaces(days['Day 1'], group, '+hotel', '60')).toEqual(before);
    expect(before[0]).toBe(days['Day 1'][0]);
    expect(before[3]).toBe(days['Day 1'][1]);
    expect(insertPlaces(days['Day 1'], group, '-removed')).toBeNull();
    expect(days['Day 1']).toHaveLength(2);
    expect(group[0].stayTime).toBe('0');
  });

  it('only projects public place data from the selected personal collection', () => {
    const place = collectionPlace({
      name: '咖啡', city: '台北', note: '私人筆記', sourceRoomId: 'secret', sourceVisitId: 'v',
    }, { secret: { visits: { v: { name: '咖啡', city: '台北', lat: 25, lng: 121, note: '私密' } } } });
    expect(place).toMatchObject({ name: '咖啡', address: '台北', lat: 25, lng: 121, memo: '' });
    expect(JSON.stringify(place)).not.toMatch(/私人筆記|secret|私密/);
    const clean = scheduledPlace({ ...place, votes: { owner: true }, indoor: true });
    expect(clean.id).not.toBe(place.id);
    expect(clean).not.toHaveProperty('votes');
    expect(clean).not.toHaveProperty('indoor');
  });

  it('keeps place identity and protected file pointers on a swap without storing temporary URLs', () => {
    const stop = { ...days['Day 1'][0], memo: '門牌', placePhoto: { storagePath: 'a', url: 'blob:a' },
      resources: [{ storagePath: 'b', url: 'blob:b' }, { url: 'https://example.org' }],
      parkingPlan: { name: '停車場' } };
    const pending = returnedPlace(stop);
    const back = scheduledPlace({ ...pending, votes: { another: true } });
    expect(back).toEqual({ ...stop, placePhoto: { storagePath: 'a', url: '' },
      resources: [{ storagePath: 'b', url: '' }, { url: 'https://example.org' }] });
    expect(stop.placePhoto.url).toBe('blob:a');
    expect(insertPlaces(days['Day 2'], [back])[1].time).toBe('09:30');
  });

  it('warns on duplicates across days while distinguishing branches at different locations', () => {
    expect(scheduledOn({ name: '別名', place_id: 'museum-1' }, days)).toBe('Day 2');
    expect(samePlace({ name: '咖啡', address: '台北' }, { name: '咖啡', address: '台南' })).toBe(false);
    expect(samePlace({ name: '店', lat: 25, lng: 121 }, { name: '店', lat: 23, lng: 121 })).toBe(false);
  });

  it('keeps each vote independent, removes only chosen entries, and cannot resurrect a removed place', () => {
    const original = { x: { id: 'x', name: 'A', votes: { jimmy: true } }, y: { id: 'y', name: 'B' } };
    const vote = { id: 'x', uid: 'alex', value: true };
    const added = applyPendingChanges(original, { vote });
    expect(added.x.votes).toEqual({ jimmy: true, alex: true });
    expect(applyPendingChanges(added, { vote: { ...vote, value: false } })).toEqual(original);
    const removed = applyPendingChanges(added, { places: { x: null } });
    expect(removed).toEqual({ y: original.y });
    expect(() => applyPendingChanges(removed, { vote })).toThrow('已被移除');
  });
});
