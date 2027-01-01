import { useCallback, useRef } from 'react';

// Paint drag/drop immediately. Each write carries the specific days the user
// saw when they made the change, including for a rapid second drag or undo.
export function useItineraryChanges({
  attachmentHydrationVersionRef, itinerary, meta, repository, dirtyBranchesRef, lastLocalWriteAtRef, setItineraryState, setSyncStatus, toast,
}) {
  const pending = useRef(null);
  const receive = useCallback((snapshot) => {
    if (pending.current) pending.current.latest = snapshot;
    else setItineraryState(snapshot);
  }, [setItineraryState]);

  const change = useCallback((updater) => {
    const next = typeof updater === 'function' ? updater(itinerary) : updater;
    const days = Object.fromEntries(Object.entries(next).filter(([id, items]) => items !== itinerary[id]));
    if (!Object.keys(days).length) return;
    attachmentHydrationVersionRef.current += 1;
    setItineraryState(next);
    const previous = pending.current;
    dirtyBranchesRef.current.itinerary = true;
    lastLocalWriteAtRef.current = Date.now();
    setSyncStatus('saving');
    const persist = async () => repository.updateItinerary(next, { days, itinerary, meta });
    const write = previous ? previous.write.then(persist) : persist();
    const batch = { latest: previous?.latest, write, id: previous?.id || Symbol() };
    pending.current = batch;
    write.then(() => {
      if (pending.current !== batch) return;
      pending.current = null;
      dirtyBranchesRef.current.itinerary = false;
      lastLocalWriteAtRef.current = Date.now();
      if (batch.latest) setItineraryState(batch.latest);
      setSyncStatus('saved');
    }, (error) => {
      if (pending.current?.id !== batch.id) return;
      const latest = pending.current.latest;
      pending.current = null;
      dirtyBranchesRef.current.itinerary = false;
      setItineraryState(latest || itinerary);
      setSyncStatus('error');
      toast.error({ title: error?.code === 'planning/stale' ? '旅伴已更新行程，請重新確認。' : '行程未儲存，請檢查連線後再試。' });
    });
  }, [attachmentHydrationVersionRef, itinerary, meta, repository, dirtyBranchesRef, lastLocalWriteAtRef, setItineraryState, setSyncStatus, toast]);
  return { change, receive };
}
