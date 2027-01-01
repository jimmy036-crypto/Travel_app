import { useEffect, useRef } from 'react';
import { clearAccountPacks } from './offlinePack.js';
import { releaseAccountReservations } from './offlineTripCache.js';

export function useOfflinePackSession(accountUid) {
  const previous = useRef(accountUid);
  useEffect(() => {
    if (previous.current && previous.current !== accountUid) {
      const uid = previous.current;
      clearAccountPacks(uid).then(() => releaseAccountReservations(uid))
        .catch(() => console.warn('無法清除已登出帳號的離線旅行包。'));
    }
    previous.current = accountUid;
  }, [accountUid]);
}
