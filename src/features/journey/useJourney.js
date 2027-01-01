import { useEffect, useMemo, useState } from 'react';
import { tripClock } from './journeyModel.js';

function readProgress(key) {
  try {
    const data = JSON.parse(localStorage.getItem(key));
    if (data && typeof data.stops === 'object' && data.stops) return data;
  } catch { /* Browser storage is optional for the live view. */ }
  return { stops: {} };
}

export function clearPrivateParking(uid, readableRooms = new Set()) {
  if (!uid) return;
  try {
    for (const key of Object.keys(localStorage)) {
      if (!key.startsWith('travel-progress:')) continue;
      const [owner, room] = JSON.parse(key.slice('travel-progress:'.length));
      if (owner !== uid || readableRooms.has(room)) continue;
      const { stops, parking } = readProgress(key);
      if (!parking) continue;
      if (Object.keys(stops).length) localStorage.setItem(key, JSON.stringify({ stops }));
      else localStorage.removeItem(key);
    }
  } catch { /* Storage may be unavailable in private browsing. */ }
}

// TripDetail is keyed by account + room. Actual visits belong to this traveler,
// not to the shared schedule. Only an explicit archive copies visits into the journal.
export function useJourney({ uid, roomId, meta, isExampleTrip, timeZone, toast }) {
  const key = `travel-progress:${JSON.stringify([uid, roomId])}`;
  const [progress, setProgress] = useState(() => readProgress(key));
  const [selectedMode, selectMode] = useState('');
  const [now, setNow] = useState(Date.now);
  useEffect(() => {
    const tick = () => setNow(Date.now());
    const timer = setInterval(tick, 15000);
    const sync = event => { if (event.key === key) setProgress(readProgress(key)); };
    window.addEventListener('storage', sync);
    window.addEventListener('focus', tick);
    document.addEventListener('visibilitychange', tick);
    return () => {
      clearInterval(timer);
      window.removeEventListener('storage', sync);
      window.removeEventListener('focus', tick);
      document.removeEventListener('visibilitychange', tick);
    };
  }, [key]);
  const clock = useMemo(() => tripClock(now, timeZone, meta), [now, timeZone, meta]);
  const hasRecords = Object.values(progress.stops).some(record => record.status || record.note || record.delay);
  const mode = selectedMode || (clock.today && !isExampleTrip ? 'live' : clock.ended && hasRecords ? 'journal' : 'plan');
  const store = (next) => {
    try {
      if (next.parking || Object.keys(next.stops).length) localStorage.setItem(key, JSON.stringify(next));
      else localStorage.removeItem(key);
      setProgress(next);
      return true;
    } catch {
      toast.error({ title: '無法儲存在此裝置', description: '請檢查儲存空間及瀏覽器的儲存權限。' });
      return false;
    }
  };
  const update = (item, changes) => {
    const stops = { ...progress.stops };
    if (changes) stops[item.id] = { ...stops[item.id], ...changes };
    else delete stops[item.id];
    return store({ ...progress, stops });
  };
  const parking = progress.parking;
  const remaining = parking?.until ? Math.ceil((parking.until - now) / 60000) : null;
  return { mode, selectMode, clock, timeZone, now, records: progress.stops, update, parking, remaining,
    setParking: value => store({ ...progress, parking: value }), clear: () => store({ stops: {} }) };
}
