import { useCallback, useMemo, useRef, useState } from 'react';

import {
  generateId,
  getNextDefaultTimeFromList,
} from '../../helpers.js';
import { calculateNextArrivalTime, isValidClockTime, previewArrivalTimes, sameSchedule } from '../itinerary/itineraryCalculations.js';
import { insertPlaces, scheduledOn, scheduledPlace } from './plannerModel.js';
import { hasBookingChanged, hasPlaceScheduleChanged } from './placeSchedule.js';

export function usePlaceActions({
  room,
  data,
  state,
  refs,
  feedback,
  callbacks,
}) {
  const addPendingRef = useRef(false);
  const [isAddingPlace, setIsAddingPlace] = useState(false);
  const { repository } = room;
  const {
    itinerary,
    currentDay,
    meta,
    editingItemData,
    exploreOriginItem,
    routeDurations,
  } = data;
  const {
    setItinerary,
    setItineraryState,
    setEditingItemData,
    setBackupItin,
    setSyncStatus,
  } = state;
  const {
    lastLocalWriteAtRef,
    placeDeleteConfirmRef,
  } = refs;
  const { confirm, toast } = feedback;
  const {
    clearOptimizationSummary,
    resetExploreState,
    setActiveTab,
  } = callbacks;

  const persistPlaceItinerary = useCallback(async (nextItinerary) => {
    if (!repository) {
      setItinerary(nextItinerary);
      return;
    }

    setSyncStatus('saving');
    lastLocalWriteAtRef.current = Date.now();
    const days = Object.fromEntries(Object.entries(nextItinerary).filter(([id, list]) => list !== itinerary[id]));
    await repository.updateItinerary(nextItinerary, { days, itinerary, meta });
    // Do not undo a more recent subscription update when a slow write completes.
    setItineraryState(meta ? (current) => current === itinerary ? nextItinerary : current : nextItinerary);
    lastLocalWriteAtRef.current = Date.now();
    setSyncStatus('saved');
  }, [
    itinerary,
    meta,
    lastLocalWriteAtRef,
    repository,
    setItinerary,
    setItineraryState,
    setSyncStatus,
  ]);

  const addPlaceFromSearch = useCallback(async (dayId, result, placeId, { position, stay } = {}) => {
    if (!result?.geometry?.location) return false;
    if (addPendingRef.current) return false;

    addPendingRef.current = true;
    setIsAddingPlace(true);

    try {
      const targetDayId = String(dayId);
      if (!Array.isArray(itinerary[targetDayId])) return false;
      const item = scheduledPlace({ ...result, place_id: placeId });
      const duplicate = scheduledOn(item, itinerary);
      const dayItems = insertPlaces(itinerary[targetDayId], [item], position, stay);
      if (!dayItems) {
        toast.warning({ title: '指定的景點已移動，請重新選擇插入位置。' });
        return false;
      }

      const nextItinerary = {
        ...itinerary,
        [targetDayId]: dayItems,
      };

      await persistPlaceItinerary(nextItinerary);
      setBackupItin(null);
      clearOptimizationSummary(targetDayId);
      toast.success({
        title: '景點已加入行程',
        description: duplicate ? `已加入 ${targetDayId}，${duplicate} 已有相同景點。`
          : `景點已加入 ${targetDayId}，行程與協作者畫面已更新。`,
      });
      return true;
    } catch (error) {
      console.error('Create place failed:', error);
      setSyncStatus('error');
      toast.error({
        title: '無法新增景點',
        description: '請檢查網路連線後再試一次。',
      });
      return false;
    } finally {
      addPendingRef.current = false;
      setIsAddingPlace(false);
    }
  }, [
    clearOptimizationSummary,
    itinerary,
    persistPlaceItinerary,
    setBackupItin,
    setSyncStatus,
    toast,
  ]);

  const addExplorePlace = useCallback(async (place, position = 'end') => {
    if (addPendingRef.current) return false;
    if (!place?.geometry?.location) {
      toast.error({
        title: '無法新增景點',
        description: '地點缺少可用的位置資訊，請返回搜尋後重試。',
      });
      return false;
    }

    addPendingRef.current = true;
    setIsAddingPlace(true);
    try {
      const safeCurrentDay = String(currentDay || 'Day 1');
      const dayList = [...(Array.isArray(itinerary[safeCurrentDay]) ? itinerary[safeCurrentDay] : [])];
      const newItem = {
        id: generateId(),
        name: String(place.name || '未命名地點'),
        place_id: String(place.place_id || ''),
        customName: '',
        lat: Number(place.geometry.location.lat()),
        lng: Number(place.geometry.location.lng()),
        address: String(place.formatted_address || place.vicinity || ''),
        time: getNextDefaultTimeFromList(dayList),
        stayTime: '0',
        memo: `⭐ Google 評價: ${place.rating || '無'}`,
        tags: ['地圖探索'],
        nextLeg: { mode: 'AUTO', mins: 30 },
      };

      const duplicate = scheduledOn(newItem, itinerary);
      if (exploreOriginItem && position !== 'end') {
        const idx = dayList.findIndex((item) => item.id === exploreOriginItem.id);
        if (idx !== -1) {
          if (position === 'before') {
            newItem.time = dayList[idx].time;
            dayList.splice(idx, 0, newItem);
          } else if (position === 'after') {
            if (dayList[idx].time) {
              let travelTime = 15;
              if (dayList[idx].nextLeg && dayList[idx].nextLeg.mode !== 'AUTO') {
                travelTime = Number(dayList[idx].nextLeg.mins);
              }
              newItem.time = calculateNextArrivalTime({
                arrivalTime: dayList[idx].time,
                stayMinutes: dayList[idx].stayTime,
                travelMinutes: travelTime,
              });
            }
            dayList.splice(idx + 1, 0, newItem);
          }
        } else {
          dayList.push(newItem);
        }
      } else {
        dayList.push(newItem);
      }

      const nextItinerary = { ...itinerary, [safeCurrentDay]: dayList };

      await persistPlaceItinerary(nextItinerary);
      setBackupItin(null);
      clearOptimizationSummary(safeCurrentDay);
      resetExploreState();
      setActiveTab('plan');
      toast.success({
        title: '景點已加入行程',
        description: duplicate ? `已加入 ${safeCurrentDay}，${duplicate} 已有相同景點。`
          : `景點已加入 ${safeCurrentDay}，行程與協作者畫面已更新。`,
      });
      return true;
    } catch (error) {
      console.error('Create explored place failed:', error);
      setSyncStatus('error');
      toast.error({
        title: '無法新增景點',
        description: '請檢查網路連線後再試一次。',
      });
      return false;
    } finally {
      addPendingRef.current = false;
      setIsAddingPlace(false);
    }
  }, [
    clearOptimizationSummary,
    currentDay,
    exploreOriginItem,
    itinerary,
    persistPlaceItinerary,
    resetExploreState,
    setActiveTab,
    setBackupItin,
    setSyncStatus,
    toast,
  ]);

  const saveEditedItem = useCallback(async (updatedItem, shouldCascade, approved) => {
    const editedDayId = String(editingItemData.dayId);
    const dayList = [...(Array.isArray(itinerary[editedDayId]) ? itinerary[editedDayId] : [])];
    const idx = dayList.findIndex((item) => item.id === updatedItem.id);

    if (idx === -1) {
      toast.error({
        title: '無法更新景點',
        description: '請檢查網路連線後再試一次。',
      });
      throw new Error('Place to edit was not found.');
    }

    // Attachment uploads may finish after another traveler has changed
    // the viewed day. Never apply a cascade against a different schedule.
    if (hasPlaceScheduleChanged(editingItemData.item, dayList[idx])
      || hasBookingChanged(editingItemData.item, dayList[idx])
      || (shouldCascade === true && approved && !sameSchedule(approved.items, dayList))) {
      const message = '行程時間、預約或交通方式已更新，請重新開啟景點再編輯。';
      toast.error({ title: '行程已更新', description: message });
      throw new Error(message);
    }

    const shouldRecalculate = shouldCascade === true
      && idx < dayList.length - 1
      && isValidClockTime(updatedItem.time)
      && hasPlaceScheduleChanged(dayList[idx], updatedItem);
    dayList[idx] = updatedItem;

    const preview = shouldRecalculate
      ? previewArrivalTimes(dayList, approved ? approved.durations : routeDurations[editedDayId], idx)
      : null;
    if (preview?.error) {
      const message = '重算後會跨日。請縮短停留或車程，或取消勾選「重新計算後續時間」。';
      toast.error({ title: '請確認抵達時間', description: message });
      throw new Error(message);
    }
    const nextItinerary = { ...itinerary, [editedDayId]: preview?.items ?? dayList };

    try {
      await persistPlaceItinerary(nextItinerary);
      setBackupItin(null);
      clearOptimizationSummary(editedDayId);
      setEditingItemData(null);
      toast.success({
        title: '景點已更新',
        description: '最新內容已同步給協作者。',
      });
    } catch (error) {
      console.error('Save place edit failed:', error);
      setSyncStatus('error');
      toast.error({
        title: '無法更新景點',
        description: '請檢查網路連線後再試一次。',
      });
      throw error;
    }
  }, [
    clearOptimizationSummary,
    editingItemData,
    itinerary,
    persistPlaceItinerary,
    routeDurations,
    setBackupItin,
    setEditingItemData,
    setSyncStatus,
    toast,
  ]);

  const deleteItineraryItem = useCallback(async (dayId, item) => {
    if (placeDeleteConfirmRef.current) return;
    placeDeleteConfirmRef.current = true;

    try {
      const shouldDelete = await confirm({
        title: '刪除這個景點？',
        description: '刪除後，這個景點會從所有協作者的行程中移除。',
        cancelLabel: '保留景點',
        confirmLabel: '刪除景點',
        danger: true,
      });

      if (!shouldDelete) return;

      const safeDayId = String(dayId);
      const targetId = String(item?.id || '');
      const currentDayItems = Array.isArray(itinerary[safeDayId]) ? itinerary[safeDayId] : [];
      const nextDayItems = currentDayItems.filter((place) => String(place?.id || '') !== targetId);

      if (!targetId || nextDayItems.length === currentDayItems.length) return;

      if (!repository) {
        throw new Error('Trip repository is not available for place deletion.');
      }

      const nextItinerary = {
        ...itinerary,
        [safeDayId]: nextDayItems,
      };

      await persistPlaceItinerary(nextItinerary);
      setBackupItin(null);
      clearOptimizationSummary(safeDayId);
      toast.success({
        title: '景點已刪除',
        description: '行程與協作者畫面已更新。',
      });

      const storagePaths = [
        String(item?.placePhoto?.storagePath || ''),
        ...(Array.isArray(item?.resources)
          ? item.resources.map((resource) => String(resource?.storagePath || ''))
          : []),
      ].filter(Boolean);

      if (repository) {
        storagePaths.forEach((storagePath) => {
          void repository.deleteAttachment({ scope: 'place', storagePath }).catch((error) => {
            console.warn('景點附件刪除失敗：', error);
          });
        });
      }
    } catch (error) {
      console.error('Delete place failed:', error);
      setSyncStatus('error');
      toast.error({
        title: '無法刪除景點',
        description: '請檢查網路連線後再試一次。',
      });
    } finally {
      placeDeleteConfirmRef.current = false;
    }
  }, [
    clearOptimizationSummary,
    confirm,
    itinerary,
    persistPlaceItinerary,
    placeDeleteConfirmRef,
    repository,
    setBackupItin,
    setSyncStatus,
    toast,
  ]);

  return useMemo(() => ({
    addPlaceFromSearch,
    addExplorePlace,
    isAddingPlace,
    saveEditedItem,
    deleteItineraryItem,
  }), [
    addExplorePlace,
    addPlaceFromSearch,
    deleteItineraryItem,
    isAddingPlace,
    saveEditedItem,
  ]);
}
