import { generateId, getNextDefaultTimeFromList } from '../../helpers.js';

export const validKey = (key) => typeof key === 'string' && /^[\w-]{1,128}$/.test(key);

export function returnedPlace(item) {
  const copy = { ...item, fromSchedule: true };
  const strip = (resource) => resource?.storagePath ? { ...resource, url: '' } : resource;
  if (copy.placePhoto) copy.placePhoto = strip(copy.placePhoto);
  else delete copy.placePhoto;
  if (Array.isArray(copy.resources)) copy.resources = copy.resources.map(strip);
  return copy;
}

export function scheduledPlace(source, pendingId) {
  if (source.fromSchedule) {
    const copy = { ...source };
    delete copy.votes;
    delete copy.claim;
    delete copy.indoor;
    delete copy.fromSchedule;
    return copy;
  }
  const location = source.geometry?.location;
  const lat = location?.lat?.() ?? source.lat;
  const lng = location?.lng?.() ?? source.lng;
  const coords = Number.isFinite(lat) && Number.isFinite(lng)
    && Math.abs(lat) <= 90 && Math.abs(lng) <= 180 ? { lat, lng } : {};
  return {
    id: pendingId ?? generateId(),
    name: String(source.customName || source.name || '未命名地點').trim(),
    place_id: String(source.place_id || ''),
    address: String(source.address || source.formatted_address || source.vicinity || source.city || ''),
    ...coords,
    time: '', stayTime: String(Math.max(0, Math.min(1440, Math.floor(Number(source.stayTime) || 0)))),
    customName: '', memo: '', tags: [], nextLeg: { mode: 'AUTO', mins: 30 },
  };
}

// A private saved place must never carry the source trip, personal notes or visit history into the shared trip.
export function collectionPlace(item, memories) {
  const linked = item.roomId && item.visitId;
  const visit = linked ? memories[item.roomId]?.visits?.[item.visitId]
    : memories[item.sourceRoomId]?.visits?.[item.sourceVisitId];
  const matches = visit?.name?.trim() === item.name?.trim()
    && (visit?.city || '').trim() === (item.city || '').trim();
  return scheduledPlace({ name: item.name, city: item.city, ...(matches ? { lat: visit.lat, lng: visit.lng } : {}) });
}

export function samePlace(a, b) {
  if (a.place_id && b.place_id) return a.place_id === b.place_id;
  if (String(a.name || '').trim() !== String(b.name || '').trim()) return false;
  if ([a.lat, b.lat, a.lng, b.lng].every(Number.isFinite)) {
    return Math.abs(a.lat - b.lat) < .0001 && Math.abs(a.lng - b.lng) < .0001;
  }
  return !a.address || !b.address || String(a.address).includes(b.address) || String(b.address).includes(a.address);
}

export function scheduledOn(place, itinerary) {
  return Object.keys(itinerary).find((dayId) => itinerary[dayId].some((item) => samePlace(place, item)));
}

export function insertPlaces(list, entries, position = '', stay = '') {
  const index = position ? list.findIndex((item) => String(item.id) === position.slice(1)) : list.length;
  if (index === -1) return null;
  const at = index + (position.startsWith('+') ? 1 : 0);
  const result = list.slice(0, at);
  for (const entry of entries) {
    result.push({
      ...entry, time: entry.time || (at === list.length ? getNextDefaultTimeFromList(result) : ''),
      stayTime: stay === '' ? entry.stayTime : String(stay),
    });
  }
  return [...result, ...list.slice(at)];
}

export function applyPendingChanges(pending = {}, changes) {
  const next = { ...pending, ...changes.places };
  for (const key of Object.keys(next)) if (next[key] === null) delete next[key];
  if (changes.vote) {
    const { id, uid, value } = changes.vote;
    if (!next[id]) throw Error('景點已被移除');
    const votes = { ...next[id].votes };
    if (value) votes[uid] = true;
    else delete votes[uid];
    next[id] = { ...next[id], votes };
  }
  return next;
}
