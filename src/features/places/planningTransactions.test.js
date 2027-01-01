import { expect, it } from 'vitest';
import { renderHook } from '@testing-library/react';
import { usePlacePlanner } from './usePlacePlanner.js';
import { returnedPlace, scheduledPlace } from './plannerModel.js';
import { commitPlanningDays, finishPlanningPlaces, reservePlanningPlaces } from './planningGuard.js';

const old = { id: 'a', name: '海灘', time: '10:00', memo: '北門', resources: [{ storagePath: 'ticket' }] };
const indoor = { id: 'b', name: '美術館', indoor: true, votes: { friend: true } };
const itinerary = { 'Day 1': [old], 'Day 2': [] };
const pendingPlaces = { b: indoor };
const baseline = { meta: { startDate: '2030-01-01', endDate: '2030-01-02' }, itinerary, pendingPlaces };
const swap = { a: returnedPlace(old), b: null };
const replacement = scheduledPlace(indoor, indoor.id);
const claim = { token: 'first', until: Date.now() + 30000 };

it('rechecks a newly locked time during insert and swap retries', () => {
  const newer = { ...itinerary, 'Day 1': [{ ...old, time: '11:30', timeLocked: true }] };
  const insert = { 'Day 1': [old, replacement] };
  const replace = { 'Day 1': [replacement] };
  expect(commitPlanningDays(newer, insert, baseline, { b: null })).toBeUndefined();
  expect(commitPlanningDays(newer, replace, baseline, swap)).toBeUndefined();
  expect(commitPlanningDays(itinerary, replace, baseline, swap)['Day 1'][0]).toMatchObject({ id: 'b' });
  expect(replacement).not.toHaveProperty('votes');
  expect(replacement).not.toHaveProperty('indoor');
});

it('preserves changes on untouched days but refuses an ID already placed on another date', () => {
  const insert = { 'Day 1': [old, replacement] };
  const changed = { ...itinerary, 'Day 2': [{ id: 'c', timeLocked: true }] };
  expect(commitPlanningDays(changed, insert, baseline, { b: null })['Day 2']).toEqual(changed['Day 2']);
  const conflict = { ...itinerary, 'Day 2': [replacement] };
  expect(commitPlanningDays(conflict, insert, baseline, { b: null })).toBeUndefined();
  expect(commitPlanningDays(conflict, { 'Day 1': [replacement] }, baseline, swap)).toBeUndefined();
});

it('stages the original with its attachment before the swap and cleans only its own reservation', () => {
  const staged = reservePlanningPlaces(pendingPlaces, swap, baseline, claim);
  expect(staged.a).toMatchObject({ ...old, claim });
  expect(staged.b).toMatchObject({ ...indoor, claim });
  const other = { ...claim, token: 'other' };
  expect(reservePlanningPlaces(staged, swap, baseline, other)).toBeUndefined();
  expect(finishPlanningPlaces(staged, swap, other.token, true)).toBeUndefined();
  expect(finishPlanningPlaces(staged, swap, claim.token, false)).toEqual(pendingPlaces);
  expect(finishPlanningPlaces(staged, swap, claim.token, true)).toEqual({ a: swap.a });
});

it('retains both stops on an uncertain acknowledgement and permits recovery after claim expiration', () => {
  const staged = reservePlanningPlaces(pendingPlaces, swap, baseline, claim);
  const retained = finishPlanningPlaces(staged, swap, claim.token, undefined);
  expect(retained).toEqual({ a: swap.a, b: indoor });
  const expired = { ...claim, until: Date.now() - 1 };
  const previous = { a: { ...swap.a, claim: expired }, b: { ...indoor, claim: expired } };
  const retry = reservePlanningPlaces(previous, swap, { ...baseline, pendingPlaces: previous }, claim);
  expect(retry).toEqual(staged);
});

it('only shows the unscheduled side of an interrupted swap, before and after the day write', () => {
  const staged = reservePlanningPlaces(pendingPlaces, swap, baseline, claim);
  const { result, rerender } = renderHook((days) => usePlacePlanner({ pendingPlaces: staged, itinerary: days }),
    { initialProps: itinerary });
  expect(result.current.pending.map((item) => item.id)).toEqual(['b']);
  rerender({ 'Day 1': [replacement], 'Day 2': [] });
  expect(result.current.pending.map((item) => item.id)).toEqual(['a']);
});
