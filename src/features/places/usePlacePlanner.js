import { useRef, useState } from 'react';
import { insertPlaces, returnedPlace, samePlace, scheduledOn, scheduledPlace, validKey } from './plannerModel.js';

export function usePlacePlanner({
  pendingPlaces, meta, itinerary, currentDay, accountUid, local, isOnline, repository, confirm, toast, t,
  dirtyBranchesRef, lastLocalWriteAtRef, setSyncStatus, setBackupItin, clearOptimizationSummary,
  handleDaySwitch, setActiveTab,
}) {
  const [opened, setOpened] = useState(null);
  const [busy, setBusy] = useState(false);
  const [stay, setStay] = useState('');
  const saving = useRef(false);
  const active = local || isOnline;
  const uid = local ? 'local' : accountUid;
  // A disconnected client can leave both copies until its reservation expires.
  const scheduledIds = new Set(Object.values(itinerary).flat().map((item) => item?.id));
  const pending = Object.entries(pendingPlaces)
    .filter(([id, item]) => validKey(id) && item?.name && !scheduledIds.has(id))
    .map(([id, item]) => ({ ...item, id }));

  const persist = async (changes, title) => {
    if (saving.current) return false;
    if (!active || dirtyBranchesRef.current.itinerary || dirtyBranchesRef.current.meta) {
      toast.warning({ title: active ? '等目前的變更儲存完成後再試。' : '連線後即可更新待安排清單。' });
      return false;
    }
    saving.current = true;
    setBusy(true);
    setSyncStatus('saving');
    lastLocalWriteAtRef.current = Date.now();
    try {
      if (changes.places || changes.days) await repository.updatePlanning(changes, { meta, itinerary, pendingPlaces });
      else await repository.updatePlanning(changes);
      if (changes.days) {
        setBackupItin(null);
        clearOptimizationSummary(...Object.keys(changes.days));
      }
      lastLocalWriteAtRef.current = Date.now();
      setSyncStatus('saved');
      if (title) toast.success({ title });
      return true;
    } catch (error) {
      if (error.code === 'planning/stale') {
        setSyncStatus('saved');
        toast.warning({ title: error.message });
        return false;
      }
      setSyncStatus('error');
      toast.error({ title: '未能儲存，請確認連線及編輯權限後再試。' });
      return false;
    } finally {
      saving.current = false;
      setBusy(false);
    }
  };

  const save = (source, indoor = false) => {
    const places = {};
    for (const item of Array.isArray(source) ? source : [source]) {
      const entry = scheduledPlace(item);
      if ([...pending, ...Object.values(places)].some((p) => samePlace(p, entry))) continue;
      places[entry.id] = { ...entry, indoor };
    }
    const count = Object.keys(places).length;
    if (!count) {
      toast.warning({ title: '已在待安排清單中' });
      return Promise.resolve(false);
    }
    const day = count === 1 && scheduledOn(Object.values(places)[0], itinerary);
    return persist({ places }, day ? `已加入待安排，${day} 也有這個地點` : `已加入 ${count} 個待安排景點`);
  };

  const schedule = async (entries, day, position, minutes, fromQueue = false) => {
    if (!itinerary[day] || (fromQueue && entries.some((item) => !pendingPlaces[item.id]))) {
      toast.warning({ title: '清單已更新，請重新選擇景點。' });
      return false;
    }
    const stops = entries.map((item) => scheduledPlace(item, fromQueue ? item.id : undefined));
    const items = insertPlaces(itinerary[day], stops, position, minutes);
    if (!items) {
      toast.warning({ title: '插入位置已變更，請重新選擇。' });
      return false;
    }
    const places = fromQueue ? Object.fromEntries(entries.map(({ id }) => [id, null])) : {};
    const duplicate = entries.map((item) => scheduledOn(item, itinerary)).find(Boolean);
    const title = duplicate ? `已加入 ${day}，${duplicate} 另有相同景點` : `已排入 ${day}，原訂時間不變`;
    if (!await persist({ places, days: { [day]: items } }, title)) return false;
    if (fromQueue) {
      handleDaySwitch(day);
      setActiveTab('plan');
    }
    return true;
  };

  const applyItinerary = (nextItinerary, places = {}, title) => {
    const days = Object.fromEntries(Object.entries(nextItinerary).filter(([id, items]) => itinerary[id] !== items));
    return persist({ places, days }, title);
  };

  const swap = (original, replacement, nextItinerary) => {
    if (!pendingPlaces[replacement.id]) {
      toast.warning({ title: '此備案已移除，請重新選擇。' });
      return Promise.resolve(false);
    }
    const returned = returnedPlace(original);
    return applyItinerary(nextItinerary, { [replacement.id]: null, [returned.id]: returned }, '已替換備案，原景點移至待安排');
  };

  const remove = async (item) => {
    if (item.placePhoto?.storagePath || item.resources?.some((resource) => resource.storagePath)) {
      toast.warning({ title: '此景點仍有附件，請先排回行程再管理附件。' });
      return false;
    }
    const accepted = await confirm({ title: `移除「${item.name}」？`, description: '只從這趟旅程的待安排清單移除。',
      confirmLabel: '移除', cancelLabel: '取消', danger: true });
    return accepted && persist({ places: { [item.id]: null } }, '已從待安排移除');
  };

  return {
    t, accountUid: local ? null : accountUid, local, uid, currentDay, itinerary, startDate: meta?.startDate,
    active, busy, pending, opened, open: (id = '') => setOpened(id), close: () => setOpened(null),
    save, schedule, swap, remove, stay, setStay, applyItinerary,
    vote: (item) => validKey(uid) && persist({ vote: { id: item.id, uid, value: !item.votes?.[uid] } }),
  };
}
