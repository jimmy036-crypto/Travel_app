import React from 'react';
import { fireEvent, render, screen, within } from '@testing-library/react';
import { describe, expect, it, vi } from 'vitest';
import { ArrivalTimeDialog } from './ArrivalTimeDialog.jsx';
import { DayPace } from './DayPace.jsx';
import { RouteSegmentDialog } from './RouteSegmentDialog.jsx';
import { detourHints, hoursWarning, initialSegment, segmentIssue, summarizeDay } from './dayPace.js';
import { latestDeparture, previewArrivalTimes, previewDelay, sameSchedule } from './itineraryCalculations.js';

const stop = (id, time, extra = {}) => ({ id, name: id, lat: 24, lng: 121, time, stayTime: 30, ...extra });
const schedule = [
  stop('水族館', '09:00', { stayTime: '150' }),
  stop('午餐', '12:00', { timeLocked: true, bufferMinutes: '10' }),
  stop('公園', '15:00', { openTime: '14:00' }),
];
const durations = [{ value: 35 }, { value: 10 }];
const clocks = (list) => list.map((item) => item.time);

describe('reservation-aware previews', () => {
  it('uses the incoming buffer, reports the latest departure and anchors later legs to a lock', () => {
    const preview = previewArrivalTimes(schedule, durations);
    expect(latestDeparture(schedule, durations, 0)).toBe('11:15');
    expect(clocks(preview.items)).toEqual(['09:00', '12:00', '12:40']);
    expect(preview.conflicts).toEqual([{ index: 1, lateMinutes: 15, latestDeparture: '11:15', estimated: false }]);
    expect(preview.items[1]).toBe(schedule[1]);
    expect(clocks(schedule)).toEqual(['09:00', '12:00', '15:00']);
    expect(latestDeparture(schedule, durations, 2)).toBe('');
    const invalid = [schedule[0], { ...schedule[1], time: '' }];
    expect(previewArrivalTimes(invalid, durations)).toMatchObject({ error: 'MISSING_TIME', items: invalid });
  });

  it('uses a manual leg before automation and does not wrap the latest departure into tomorrow', () => {
    const items = [
      stop('月台', '00:05', { nextLeg: { mode: 'TRAIN', mins: 45 } }),
      stop('轉車', '00:20', { bufferMinutes: 5 }),
    ];
    expect(latestDeparture(items, durations, 0)).toBe('');
    const preview = previewArrivalTimes(items, durations, 0, new Set([1]));
    expect(preview.conflicts[0]).toMatchObject({ lateMinutes: 65, latestDeparture: '' });
    expect(previewArrivalTimes(items, durations).items[1].time).toBe('01:25');
  });

  it('delays only later unlocked stops up to the first reservation and preserves the original', () => {
    const items = [stop('起點', '08:00'), stop('早市', '09:00'), stop('預約', '10:00', { timeLocked: true }), stop('終點', '17:00')];
    const preview = previewDelay(items, [], 0, 15);
    expect(clocks(preview.items)).toEqual(['08:00', '09:15', '10:00', '17:00']);
    expect(preview.conflicts).toEqual([{ index: 2, lateMinutes: 15, latestDeparture: '09:30', estimated: true }]);
    expect(preview.estimated).toBe(2);
    expect(items[1].time).toBe('09:00');
    expect(previewDelay(schedule, durations, 0, 30).conflicts[0].lateMinutes).toBe(45);
    const late = [stop('晚餐', '22:00'), stop('宵夜', '23:50')];
    expect(previewDelay(late, durations, 0, 15)).toMatchObject({ error: 'OVERNIGHT', items: late });
    expect(previewDelay([stop('未定', '')], [], 0, 30).error).toBe('MISSING_TIME');
  });

  it('invalidates previews when a partner edits locks, hours or buffers', () => {
    for (const field of ['timeLocked', 'bufferMinutes', 'openTime', 'closeTime']) {
      expect(sameSchedule(schedule, [{ ...schedule[0], [field]: 'changed' }, ...schedule.slice(1)])).toBe(false);
    }
    expect(sameSchedule(schedule, [{ ...schedule[0], memo: '備註' }, ...schedule.slice(1)])).toBe(true);
  });

  it('handles overnight opening windows and warns only when provided hours conflict', () => {
    const night = { openTime: '20:00', closeTime: '02:00' };
    expect(hoursWarning(stop('餐廳', '01:00', night))).toBe('');
    expect(hoursWarning(stop('餐廳', '01:55', night))).toContain('超過打烊時間');
    expect(hoursWarning(stop('餐廳', '19:45', night))).toContain('早到 15 分');
    expect(hoursWarning(stop('景點', '23:00', { closeTime: '18:00' }))).toContain('已打烊');
    expect(hoursWarning(stop('景點', ''))).toBe('');
  });

  it('makes conflicts and hours visible in the preview, saving only by confirmation', () => {
    const onApply = vi.fn();
    render(<ArrivalTimeDialog t={{}} preview={{ dayId: 'Day 1', items: schedule, durations }}
      currentItems={schedule} onApply={onApply} onClose={() => {}} />);
    expect(screen.getByText(/晚到 15 分，上一站最晚 11:15/)).toBeVisible();
    expect(screen.getByText(/14:00 開門/)).toBeVisible();
    expect(screen.getByText('已鎖定')).toBeVisible();
    expect(onApply).not.toHaveBeenCalled();
    fireEvent.click(screen.getByRole('button', { name: '套用時間' }));
    expect(onApply).toHaveBeenCalledWith(['09:00', '12:00', '12:40']);
  });
});

describe('daily pacing and constrained route segments', () => {
  const stops = Array.from({ length: 7 }, (_, index) => stop(String(index), '09:00'));
  const items = [
    { ...stops[0], nextLeg: { mode: 'WALK', mins: 5 } },
    ...stops.slice(1, 4),
    { ...stops[4], timeLocked: true },
    ...stops.slice(5),
  ];

  it('shows a compact summary with travel, dwell, buffer, positive free time and conflicts separately', () => {
    expect(summarizeDay(schedule, durations)).toMatchObject({
      pace: '需留意', buffer: 10, stay: 210, travel: 45, occupied: 265, free: 140, estimated: 0,
    });
    render(<DayPace dayId="Day 1" itinerary={{ 'Day 1': schedule }} durations={durations} t={{}} />);
    expect(screen.queryByRole('dialog')).toBeNull();
    fireEvent.click(screen.getByRole('button', { name: /行程負擔/ }));
    const sheet = within(screen.getByRole('dialog'));
    expect(sheet.getByText('站間空檔')).toBeVisible();
    expect(sheet.getByText('2 時 20 分')).toBeVisible();
    expect(sheet.getByText(/上一站最晚/)).toBeVisible();
  });

  it('recommends a closer day from straight-line distance without suggesting a fixed booking', () => {
    const trip = {
      'Day 1': [stop('A', '09:00'), stop('B', '10:00', { lat: 24.5 }), stop('C', '11:00')],
      'Day 2': [stop('D', '09:00', { lat: 24.501 })],
    };
    expect(detourHints(trip, 'Day 1')[0].near).toContain('第二天');
    trip['Day 1'][1].timeLocked = true;
    expect(detourHints(trip, 'Day 1')).toEqual([]);
  });

  it('starts after a manual leg and ends at the next lock', () => {
    expect(segmentIssue(items.slice(0, 4))).toContain('自訂交通');
    expect(segmentIssue(items.slice(1))).toContain('已鎖定');
    expect(initialSegment(items)).toEqual({ start: 1, end: 4 });
    expect(segmentIssue(items.slice(1, 5))).toBe('');
    expect(initialSegment(Array(30).fill(stops[0]))).toEqual({ start: 0, end: 24 });
  });

  it('sends only approved scope to routing and blocks stale selections', () => {
    const onAnalyze = vi.fn();
    const dialog = (list) => <RouteSegmentDialog dayId="Day 1" currentItems={list} onAnalyze={onAnalyze} onClose={() => {}} t={{}} />;
    const { rerender } = render(dialog(items));
    const button = screen.getByRole('button', { name: '預覽路線' });
    fireEvent.click(button);
    expect(onAnalyze).toHaveBeenCalledWith('Day 1', { start: 1, end: 4 });
    fireEvent.change(screen.getByLabelText('區段終點'), { target: { value: '6' } });
    expect(button).toBeDisabled();
    expect(screen.getByRole('alert')).toHaveTextContent('已鎖定');
    rerender(dialog(stops));
    expect(screen.getByRole('alert')).toHaveTextContent('行程已變更');
    expect(onAnalyze).toHaveBeenCalledTimes(1);
  });
});
