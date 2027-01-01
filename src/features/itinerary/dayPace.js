import { getDayDisplay, isValidCoordinates, timeToMins } from '../../helpers.js';
import { haversineMeters } from '../parking/parkingFacilityModel.js';
import { isValidClockTime, legTiming } from './itineraryCalculations.js';

export const stopName = (item) => String(item.customName || item.name || '未命名景點');
const stayMinutes = (item) => Math.max(0, Number(item.stayTime) || 0);

// User-entered hours apply to the date being planned. A live "open now"
// indicator cannot tell us if a future visit falls within business hours.
export function hoursWarning(item) {
  if (!isValidClockTime(item?.time)) return '';
  let when = timeToMins(item.time);
  const opens = isValidClockTime(item.openTime) ? timeToMins(item.openTime) : null;
  let closes = isValidClockTime(item.closeTime) ? timeToMins(item.closeTime) : null;
  if (opens !== null && closes !== null) {
    if (opens === closes) return '';
    if (closes < opens) {
      if (when < closes) when += 1440;
      closes += 1440;
    }
  }
  if (opens !== null && when < opens) return `早到 ${opens - when} 分，${item.openTime} 開門`;
  if (closes !== null && when >= closes) return `抵達時已打烊，營業至 ${item.closeTime}`;
  if (closes !== null && when + stayMinutes(item) > closes) return `停留將超過打烊時間 ${item.closeTime}`;
  return '';
}

export const lateWarning = ({ lateMinutes, latestDeparture, estimated }) =>
  `${estimated ? '暫估' : '預計'}晚到 ${lateMinutes} 分${latestDeparture ? `，上一站最晚 ${latestDeparture} 離開` : '，需前一天出發'}`;

export function summarizeDay(items, durations) {
  const warnings = [];
  let travel = 0;
  let stay = 0;
  let buffer = 0;
  let free = 0;
  let estimated = 0;
  let untimed = 0;
  items.forEach((item, i) => {
    stay += stayMinutes(item);
    if (!isValidClockTime(item.time)) untimed++;
    const hours = hoursWarning(item);
    if (hours) warnings.push({ index: i, text: hours });
    if (!i) return;
    const leg = legTiming(items, durations, i - 1);
    travel += leg.travel;
    buffer += leg.buffer;
    if (leg.estimated) estimated++;
    if (leg.slack == null) return;
    if (leg.slack < 0) warnings.push({ index: i, text: lateWarning({ ...leg, lateMinutes: -leg.slack }) });
    else free += leg.slack;
  });
  const occupied = stay + travel + buffer;
  const pace = warnings.length ? '需留意' : untimed ? '待排時間'
    : occupied >= 600 || (occupied >= 300 && free < 30) ? '較緊湊' : '有餘裕';
  return { pace, stay, travel, buffer, free, occupied, estimated, untimed, warnings };
}

// Use the two straight approaches minus the direct chord only as a local hint.
// Never report it as driving distance or request routes just to score a day.
export function detourHints(itinerary, dayId, startDate) {
  const items = itinerary[dayId] || [];
  const candidates = Object.entries(itinerary).filter(([id, day]) =>
    id !== dayId && /^Day \d+$/.test(id) && Array.isArray(day)
  );
  const detours = [];
  for (let i = 1; i < items.length - 1; i++) {
    const [a, b, c] = items.slice(i - 1, i + 2);
    if (b.timeLocked || ![a, b, c].every((stop) => isValidCoordinates(stop))) continue;
    if ([a, b].some((stop) => (stop.nextLeg?.mode || 'AUTO') !== 'AUTO')) continue;
    const via = haversineMeters(a, b) + haversineMeters(b, c);
    const extra = via - haversineMeters(a, c);
    if (extra < 3000 || extra < via / 4) continue;
    let near;
    let best = Math.min(3000, extra / 2);
    for (const [id, day] of candidates) {
      for (const other of day) {
        if (!isValidCoordinates(other)) continue;
        const distance = haversineMeters(b, other);
        if (distance < best) {
          best = distance;
          const date = getDayDisplay(id, startDate);
          near = `${date.dateStr || date.title} 的「${stopName(other)}」`;
        }
      }
    }
    detours.push({ index: i, extra, near });
  }
  return detours.sort((a, b) => b.extra - a.extra).slice(0, 3);
}

export function segmentIssue(items) {
  if (items.length < 4) return '起點和終點會保留，請選擇至少 4 站。';
  if (items.length > 25) return '一次最多分析 25 站，請縮短區段。';
  const locked = items.slice(1, -1).find((item) => item.timeLocked);
  if (locked) return `「${stopName(locked)}」已鎖定，請以它為起點或終點，分段安排。`;
  const manual = items.slice(0, -1).find((item) => (item.nextLeg?.mode || 'AUTO') !== 'AUTO');
  if (manual) return `「${stopName(manual)}」後為自訂交通，請避開這一段。`;
  if (!items.every((item) => isValidCoordinates(item))) return '區段內有景點缺少座標，請換一段或重新選擇地點。';
  return '';
}

// Prefer the longest uninterrupted drive, before a fixed booking if tied.
export function initialSegment(items) {
  let start = 0;
  let end = items.length - 1;
  let longest = 0;
  for (let i = 0; i < items.length - 3; i++) {
    for (let j = Math.min(i + 24, items.length - 1); j - i >= Math.max(3, longest + 1); j--) {
      if (segmentIssue(items.slice(i, j + 1))) continue;
      start = i;
      end = j;
      longest = j - i;
      break;
    }
  }
  return { start, end };
}
