import { getInclusiveDayCount } from '../../helpers.js';

const toSafeList = (value) => Array.isArray(value) ? [...value] : Object.values(value || {});

export const normalizeItinerary = (rawValue, meta) => {
  const rawItinerary = rawValue && typeof rawValue === "object" ? rawValue : {};
  const dayCount = Math.max(1, getInclusiveDayCount(meta?.startDate, meta?.endDate));
  const safeItinerary = /** @type {Record<string, any[]>} */ ({});

  for (let dayNumber = 1; dayNumber <= dayCount; dayNumber += 1) {
    const dayId = `Day ${dayNumber}`;
    safeItinerary[dayId] = toSafeList(rawItinerary[dayId]);
  }

  const lastDayId = `Day ${dayCount}`;
  Object.entries(rawItinerary).forEach(([dayId, rawItems]) => {
    const match = /^Day\s+(\d+)$/.exec(dayId);
    if (!match || Number(match[1]) <= dayCount) return;

    const orphanItems = toSafeList(rawItems);
    if (orphanItems.length === 0) return;
    safeItinerary[lastDayId].push(...orphanItems.map((item) => ({
      ...item,
      tags: [...(Array.isArray(item?.tags) ? item.tags : []), "⚠️ 日期變更移入"],
    })));
  });

  return safeItinerary;
};

// RTDB drops empty arrays and maps. Compare normalized, persisted values only.
function stableData(value) {
  if (Array.isArray(value)) return value.length ? value.map(stableData) : undefined;
  if (!value || typeof value !== 'object') return value ?? undefined;
  const entries = Object.keys(value).filter((key) => !(key === 'url' && value.storagePath)).sort().map((key) => [key, stableData(value[key])]).filter(([, child]) => child !== undefined);
  return entries.length ? Object.fromEntries(entries) : undefined;
}

function equalData(a, b) {
  return JSON.stringify(stableData(a)) === JSON.stringify(stableData(b));
}

export function stalePlanner() {
  return Object.assign(new Error('行程或待安排清單已更新，請重新確認後再試。'), { code: 'planning/stale' });
}

export function checkDays(rawItinerary, days, baseline) {
  const meta = baseline.meta;
  const normalized = normalizeItinerary(rawItinerary, meta);
  for (const id of Object.keys(days)) {
    if (!Array.isArray(normalized[id]) || !equalData(normalized[id], baseline.itinerary[id])) throw stalePlanner();
  }
  const count = Object.keys(normalized).length;
  return days[`Day ${count}`]
    ? Object.keys(rawItinerary || {}).filter((id) => /^Day \d+$/.test(id) && Number(id.slice(4)) > count)
    : [];
}

function content(entry) {
  if (!entry) return null;
  const copy = { ...entry };
  delete copy.votes;
  delete copy.claim;
  return copy;
}

export function pendingMatches(current, changes, baseline) {
  return Object.entries(changes).every(([id, value]) => value
    ? !current[id] : !!current[id] && equalData(content(current[id]), content(baseline[id])));
}

function stopIds(days) {
  return Object.values(days || {}).flatMap(toSafeList).map((item) => item?.id).filter(Boolean);
}

// Called on every RTDB retry, including retries after another member changes a locked time.
export function commitPlanningDays(current, days, baseline, places = {}) {
  const next = { ...current, ...days };
  try {
    for (const id of checkDays(current, days, baseline)) delete next[id];
  } catch { return; }
  const ids = stopIds(next);
  const after = new Set(ids);
  if (after.size !== ids.length) return;
  const before = new Set(stopIds(current));
  for (const [id, returned] of Object.entries(places)) {
    const wasScheduled = Boolean(returned);
    if (before.has(id) !== wasScheduled || after.has(id) === wasScheduled) return;
  }
  return next;
}

// Stage both sides before changing the itinerary. A pending copy left after an
// interruption is hidden while its ID is scheduled and can be staged again.
export function reservePlanningPlaces(entries, places, baseline, claim) {
  if (claim.until <= Date.now()) return;
  const next = { ...entries };
  const scheduled = new Set(stopIds(baseline.itinerary));
  for (const [id, returned] of Object.entries(places)) {
    const entry = entries?.[id];
    if (entry?.claim?.until > Date.now()) return;
    if (scheduled.has(id) !== Boolean(returned)) return;
    if (!entry && !returned) return;
    if (entry && !equalData(content(entry), content(baseline.pendingPlaces[id]))) return;
    next[id] = { ...(returned || entry), claim };
  }
  return next;
}

export function finishPlanningPlaces(entries, places, token, committed) {
  const next = { ...entries };
  let changed = false;
  for (const [id, returned] of Object.entries(places)) {
    if (entries?.[id]?.claim?.token !== token) continue;
    changed = true;
    // On an uncertain acknowledgement retain both copies. The itinerary ID
    // determines which one should still be offered to the user.
    const discard = returned ? committed === false : committed === true;
    if (discard) delete next[id];
    else {
      next[id] = { ...entries[id] };
      delete next[id].claim;
    }
  }
  return changed ? next : undefined;
}
