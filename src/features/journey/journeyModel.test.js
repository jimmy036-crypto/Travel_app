import { describe, expect, it } from 'vitest';
import { moveItineraryItem } from '../itinerary/itineraryCalculations.js';
import { currentIndex, moveStop, navigationUrl, tripClock, visitDraft } from './journeyModel.js';

const meta = { startDate: '2030-01-01', endDate: '2030-01-03' };
const items = [{ id: 'sun', name: '看日出', time: '06:30' }, { id: 'meal', name: '午餐', time: '12:00', timeLocked: true }];
const itinerary = { 'Day 1': items, 'Day 2': [] };

describe('旅途中與規劃資料分離', () => {
  it('uses destination local midnight even when the device has not changed days yet', () => {
    const noon = Date.parse('2030-01-01T15:00:00Z');
    expect(tripClock(noon, 'Asia/Tokyo', meta)).toMatchObject({ today: 'Day 2', time: '00:00' });
    expect(tripClock(noon, 'Asia/Taipei', meta).today).toBe('Day 1');
    expect(tripClock(noon + 2 * 86400000, 'Asia/Tokyo', meta)).toMatchObject({ ended: true, today: '' });
  });
  it('chooses the matching stop by time but respects an active stay and skips completed items', () => {
    expect(currentIndex(items, {}, '12:40')).toBe(1);
    expect(currentIndex(items, { sun: { status: 'arrived' } }, '12:40')).toBe(0);
    expect(currentIndex(items, { sun: { status: 'done' }, meal: { status: 'skipped' } }, '12:40')).toBe(-1);
  });
  it('moving a stop retains times and never moves a reservation', () => {
    expect(moveStop(itinerary, 'Day 1', 'meal', 'Day 2', 0)).toBeNull();
    expect(moveStop(itinerary, 'Day 1', 'sun', 'Day 2', 0)).toEqual({ 'Day 1': [items[1]], 'Day 2': [items[0]] });
    expect(itinerary['Day 1']).toHaveLength(2);
    const drag = { itinerary, sourceDay: 'Day 1', sourceIndex: 1, destinationIndex: 0 };
    expect(moveItineraryItem({ ...drag, destinationDay: 'Day 2' })).toMatchObject({ ok: false, error: 'LOCKED_DAY', nextItinerary: itinerary });
    expect(moveItineraryItem({ ...drag, destinationDay: 'Day 1' })).toMatchObject({ ok: true, movedItem: items[1] });
  });
  it('only records explicit marks, preserving elapsed time separately from scheduled times', () => {
    const visits = visitDraft(itinerary, meta.startDate, { sun: { status: 'done', arrival: '06:35', departure: '06:50', duration: 15 }, meal: { delay: 20, note: '排隊中' } });
    expect(visits['Day%201~meal']).toMatchObject({ status: 'unconfirmed', note: '延長 20 分鐘 · 排隊中' });
    expect(visits['Day%201~sun']).toMatchObject({ status: 'visited', note: '06:35 抵達 · 06:50 離開 · 停留 15 分鐘' });
    expect(items[0].time).toBe('06:30');
  });
  it('respects explicit links, prefers an address over a nickname and routes on foot back to the car', () => {
    expect(navigationUrl({ navigationUrl: 'https://maps.example/station' })).toBe('https://maps.example/station');
    expect(new URL(navigationUrl({ lat: null, lng: null, address: '台東', customName: '第一站' })).searchParams.get('destination')).toBe('台東');
    expect(navigationUrl({ location: { lat: 25, lng: 121 } }, true)).toContain('destination=25%2C121&travelmode=walking');
  });
});
