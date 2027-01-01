import { extractVisitCandidates } from '../memories/journalModel.js';
import { isValidClockTime } from '../itinerary/itineraryCalculations.js';

export const stopName = (stop) => stop.customName || stop.name || '未命名地點';
export const minutes = (value) => isValidClockTime(value) ? Number(value.slice(0, 2)) * 60 + Number(value.slice(3)) : null;

export function tripClock(now, timeZone, meta) {
  const fields = Object.fromEntries(new Intl.DateTimeFormat('en-GB', {
    year: 'numeric', month: '2-digit', day: '2-digit', hour: '2-digit', minute: '2-digit', hourCycle: 'h23', timeZone,
  }).formatToParts(now).map(({ type, value }) => [type, value]));
  const date = `${fields.year}-${fields.month}-${fields.day}`;
  const day = Math.round((Date.parse(date) - Date.parse(meta?.startDate)) / 86400000) + 1;
  return {
    date, time: `${fields.hour}:${fields.minute}`,
    today: day > 0 && date <= meta?.endDate ? `Day ${day}` : '',
    ended: Boolean(meta?.endDate && date > meta.endDate),
  };
}

export function currentIndex(items, records, time) {
  const arrived = items.findIndex(item => records[item.id]?.status === 'arrived');
  if (arrived >= 0) return arrived;
  const pending = items.map((item, index) => ({ item, index })).filter(({ item }) => !records[item.id]?.status);
  if (time) {
    const started = pending.filter(({ item }) => isValidClockTime(item.time) && item.time <= time);
    if (started.length) return started.at(-1).index;
  }
  return pending[0]?.index ?? -1;
}

export function moveStop(itinerary, dayId, id, targetDay, position) {
  const item = itinerary[dayId]?.find(stop => stop.id === id);
  const target = itinerary[targetDay];
  if (!item || item.timeLocked || dayId === targetDay || !target || position < 0 || position > target.length) return null;
  const copy = [...target];
  copy.splice(position, 0, item);
  return { ...itinerary, [dayId]: itinerary[dayId].filter(stop => stop.id !== id), [targetDay]: copy };
}

export function visitDraft(itinerary, startDate, records) {
  const visits = {};
  for (const { visitId, ...place } of extractVisitCandidates(itinerary, startDate)) {
    const progress = records[place.itemId];
    if (!progress?.status && !progress?.note && !progress?.delay) continue;
    const note = [
      progress.arrival && `${progress.arrival} 抵達`,
      progress.departure && `${progress.departure} 離開`,
      progress.duration != null && `停留 ${progress.duration} 分鐘`,
      progress.delay && `延長 ${progress.delay} 分鐘`,
      progress.note,
    ].filter(Boolean).join(' · ');
    visits[visitId] = { ...place, status: !progress.status ? 'unconfirmed' : progress.status === 'skipped' ? 'missed' : 'visited', note, city: '' };
  }
  return visits;
}

export function navigationUrl(item, walking = false) {
  const custom = String(item.navigationUrl || '').trim();
  if (!walking && /^https?:\/\//i.test(custom)) return custom;
  const location = item.location || item;
  const valid = [location.lat, location.lng].every(n => n != null && n !== '' && Number.isFinite(Number(n)))
    && Math.abs(location.lat) <= 90 && Math.abs(location.lng) <= 180;
  const destination = valid ? `${location.lat},${location.lng}` : item.address || item.name || item.customName;
  if (!destination) return '';
  const params = new URLSearchParams({ api: '1', destination });
  if (item.googlePlaceId || item.place_id) params.set('destination_place_id', item.googlePlaceId || item.place_id);
  if (walking) params.set('travelmode', 'walking');
  return `https://www.google.com/maps/dir/?${params}`;
}
