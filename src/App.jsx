// ============================================================================
// (1) 模組引入與全局設定
// ============================================================================
import React, { lazy, Suspense, useState, useEffect, useCallback, useMemo, useRef } from 'react';
import { DEFAULT_APPEARANCE, DEFAULT_TRIP_COLOR } from './config/appearance.js';
import railwayPrint from './features/memories/coastal-railway.webp';
import { APIProvider } from '@vis.gl/react-google-maps';

// 引入 Firebase 與 Helper
import { db, storage } from "./firebase";
import { get, onValue, ref as dbRef, update } from "firebase/database";
import { API_KEY } from "./constants";
import {
  CURRENT_RELEASE_NOTES,
  clearCurrentReleaseTourPending,
  hasPendingCurrentReleaseTour,
  hasSeenCurrentRelease,
  markCurrentReleaseTourPending,
  markCurrentReleaseSeen,
} from "./config/releaseNotes";
import {
  extractRoomId,
  generateId,
  getInclusiveDayCount,
  getThemeClasses,
  isValidCoordinates,
  normalizeMembers,
  readJsonStorage,
  readStorage,
  writeStorage
} from "./helpers";

// 引入拆分出去的核心元件與 UI
const TripDetail = lazy(() => import('./TripDetail.jsx'));
const LobbyNextTripSummary = lazy(() => import('./features/lobby/LobbyNextTripSummary.jsx'));
const TravelJournal = lazy(() => import('./features/memories/TravelJournal.jsx'));
const UXFoundationDemo = import.meta.env.DEV
  ? lazy(() => import('./components/ui/UXFoundationDemo.jsx'))
  : null;
// 💡 加上 .jsx 副檔名，幫助編輯器精準定位
import {
  DateRangePickerModal,
  DestinationSearch,
} from './components/UIComponents.jsx';
import { FeatureTour } from './components/FeatureTour.jsx';
import { WhatsNewDialog } from './components/WhatsNewDialog.jsx';
import { AppSettingsMenu } from './components/AppSettingsMenu.jsx';
import { AppearanceDialog } from './components/AppearanceDialog.jsx';
import { Button } from './components/ui/Button.jsx';
import { EmptyState } from './components/ui/EmptyState.jsx';
import { Icon } from './components/ui/Icon.jsx';
import { useToast } from './components/ui/useToast.js';
import { useConfirm } from './components/ui/useConfirm.js';
import { checkForPwaUpdate } from './pwaUpdateController.js';
import { useTravelThemeTone } from './hooks/useTravelThemeTone.js';
import { useOnlineStatus } from './hooks/useOnlineStatus.js';
import { OfflineBanner } from './components/OfflineBanner.jsx';
import { listOfflineTripSummaries, removeOfflineTripSnapshot, readOfflineTripSnapshot } from './features/offline/offlineTripCache.js';
import { clearPrivateParking } from './features/journey/useJourney.js';
import { useOfflinePackSession } from './features/offline/useOfflinePackSession.js';
import { OfflineTripPreview } from './features/offline/OfflineTripPreview.jsx';
import { DemoTripEntryCard } from './features/onboarding/DemoTripEntryCard.jsx';
import { TripCard } from './components/TripCard.jsx';
import { FeatureIntroductionButton } from './features/onboarding/FeatureIntroductionButton.jsx';
import FirstRunWelcomeDialog from './features/onboarding/FirstRunWelcomeDialog.jsx';
import { createFirebaseTripRepository } from './features/trip-data/firebaseTripRepository.js';
import {
  createLocalExampleTemplateSnapshot,
  createLocalExampleTripRepository,
} from './features/trip-data/localExampleTripRepository.js';
import {
  LOCAL_EXAMPLE_SAVE_ERROR_MESSAGE,
  LOCAL_EXAMPLE_TRIP_ID,
} from './features/trip-data/exampleTripConstants.js';
import {
  markFirstRunOnboardingSeen,
  readFirstRunEligibilitySnapshot,
  shouldShowFirstRunOnboarding,
} from './features/onboarding/onboardingState.js';
import {
  isExampleTripHidden,
  setExampleTripHidden,
} from './features/onboarding/exampleTripVisibility.js';
import { selectLobbyTripSummary } from './features/lobby/lobbyTripSummary.js';
import { useLobbyTodayKey } from './features/lobby/useLobbyTodayKey.js';
import { useAuthSession } from './features/auth/useAuthSession.js';
import { useTravelJournal } from './features/memories/useTravelJournal.js';
import { useJournalRoute } from './features/memories/useJournalRoute.js';
import './features/memories/memories.css';
import { AccountSection } from './features/auth/AccountSection.jsx';
import { SignInDialog } from './features/auth/SignInDialog.jsx';
import { TripSharingDialog } from './features/trip-access/TripSharingDialog.jsx';
import { DeleteTripDialog } from './features/trip-access/DeleteTripDialog.jsx';
import {
  createTripAccessClient,
  extractInviteToken,
  getCallableErrorMessage,
} from './features/trip-access/tripAccessClient.js';

const IS_FIREBASE_EMULATOR =
  import.meta.env.VITE_USE_FIREBASE_EMULATOR === "true";
const PENDING_INVITE_SESSION_KEY = 'travel-pending-invite-v1';

const captureInviteTokenFromLocation = () => {
  if (typeof window === 'undefined') return '';
  const url = new URL(window.location.href);
  const hashParams = new URLSearchParams(url.hash.replace(/^#/u, ''));
  const hadQueryInvite = url.searchParams.has('invite');
  const token = extractInviteToken(hashParams.get('invite'));
  url.searchParams.delete('invite');
  if (!token) {
    if (hadQueryInvite) {
      window.history.replaceState(
        null,
        '',
        `${url.pathname}${url.search}${url.hash}`,
      );
    }
    return '';
  }
  try {
    window.sessionStorage.setItem(PENDING_INVITE_SESSION_KEY, token);
  } catch {
    // In-memory state still handles browsers that block sessionStorage.
  }
  if (hashParams.has('invite')) url.hash = '';
  window.history.replaceState(
    null,
    '',
    `${url.pathname}${url.search}${url.hash}`,
  );
  return token;
};

const readPendingInviteToken = () => {
  const captured = captureInviteTokenFromLocation();
  if (captured) return captured;
  try {
    return extractInviteToken(window.sessionStorage.getItem(PENDING_INVITE_SESSION_KEY));
  } catch {
    return '';
  }
};

const clearPendingInviteToken = () => {
  if (typeof window === 'undefined') return;
  try {
    window.sessionStorage.removeItem(PENDING_INVITE_SESSION_KEY);
  } catch {
    // Nothing else to clear when storage is unavailable.
  }
};

const FIREBASE_DATABASE_NAMESPACE = (() => {
  try {
    const databaseUrl = new URL(
      String(import.meta.env.VITE_FIREBASE_DATABASE_URL || ""),
    );
    return databaseUrl.hostname.split(".")[0] || "";
  } catch {
    return "";
  }
})();

const BUILT_IN_EXAMPLE_TRIP = createLocalExampleTemplateSnapshot();

const formatDateForInput = (date) => {
  const year = date.getFullYear();
  const month = String(date.getMonth() + 1).padStart(2, "0");
  const day = String(date.getDate()).padStart(2, "0");
  return `${year}-${month}-${day}`;
};

// ============================================================================
// (2) 核心視圖：首頁大廳 (TravelApp)
// ============================================================================
export default function TravelApp() {
  const { isOnline, hasBeenOffline } = useOnlineStatus();
  const toast = useToast();
  const confirm = useConfirm();
  const authSession = useAuthSession();
  const tripAccessClient = useMemo(() => createTripAccessClient(), []);
  const accountUid = String(authSession.user?.uid || '');
  useOfflinePackSession(accountUid);
  const journal = useTravelJournal(accountUid, isOnline);
  const { route: journalRoute, navigate: navigateJournal, back: journalBack, scrollRef: journalScroll } = useJournalRoute(accountUid);
  const journalView = journalRoute.view;
  const [archiveRequest, setArchiveRequest] = useState(null);
  const activeJournalTab = useRef(null);
  const closeArchive = () => {
    setArchiveRequest(null);
    // A successful archive removes its trigger from the trip list.
    requestAnimationFrame(() => {
      if (document.activeElement === document.body) activeJournalTab.current?.focus();
    });
  };
  const archiveTrip = archiveRequest?.uid === accountUid ? archiveRequest.trip : null;
  const currentAccountUidRef = useRef(accountUid);
  currentAccountUidRef.current = accountUid;
  const isOnlineRef = useRef(isOnline);
  isOnlineRef.current = isOnline;
  const toastRef = useRef(toast);
  toastRef.current = toast;
  
  const lastOnlineState = useRef(isOnline);
  useEffect(() => {
    if (isOnline && !lastOnlineState.current && hasBeenOffline) {
      toast.info({
        title: '已恢復連線',
        description: '請稍候確認最新資料已同步。',
      });
    }
    lastOnlineState.current = isOnline;
  }, [isOnline, hasBeenOffline, toast]);

  useEffect(() => {
    if (authSession.user) setShowSignInDialog(false);
  }, [authSession.user]);

  const [firstRunSnapshot] = useState(() => readFirstRunEligibilitySnapshot());

  const [myTrips, setMyTrips] = useState([]);
  const [tripsOwnerUid, setTripsOwnerUid] = useState('');
  const [hiddenTripIds, setHiddenTripIds] = useState([]);
  const [hiddenTripsOwnerUid, setHiddenTripsOwnerUid] = useState('');
  const accountTrips = useMemo(
    () => (accountUid && tripsOwnerUid === accountUid ? myTrips : []),
    [accountUid, myTrips, tripsOwnerUid],
  );
  const visibleTrips = useMemo(
    () => accountTrips.filter((trip) => !journal.memories[trip.roomId]?.archived && (
      trip?.role === 'owner'
      || hiddenTripsOwnerUid !== accountUid
      || !hiddenTripIds.includes(String(trip.roomId))
    )),
    [accountTrips, accountUid, hiddenTripIds, hiddenTripsOwnerUid, journal.memories],
  );
  const activeVisibleTrips = useMemo(
    () => visibleTrips.filter((trip) => trip?.accessStatus === 'active'),
    [visibleTrips],
  );
  // Keep the lobby in its hydration state until Auth and the account-scoped
  // userTrips index have both resolved. Otherwise a returning cloud user can
  // briefly be treated as a first-time user before the listener attaches.
  const [tripsLoading, setTripsLoading] = useState(true);
  const [tripListError, setTripListError] = useState('');
  const [tripListRefreshVersion, setTripListRefreshVersion] = useState(0);
  const [showSignInDialog, setShowSignInDialog] = useState(false);
  const [signInReason, setSignInReason] = useState('cloud');
  const [showSharingDialog, setShowSharingDialog] = useState(false);
  const sharingReturnFocusRef = useRef(null);
  const [activeTripRole, setActiveTripRole] = useState('');
  const [tripPendingDeletion, setTripPendingDeletion] = useState(null);
  const [tripPendingDeletionAccountUid, setTripPendingDeletionAccountUid] = useState('');
  const visibleTripPendingDeletion = (
    accountUid && tripPendingDeletionAccountUid === accountUid
      ? tripPendingDeletion
      : null
  );
  const [isDeletingTrip, setIsDeletingTrip] = useState(false);
  const [deleteTripError, setDeleteTripError] = useState('');
  const [pendingRoomDeepLink, setPendingRoomDeepLink] = useState(() => {
    if (typeof window === 'undefined') return '';
    return extractRoomId(new URLSearchParams(window.location.search).get('room')) || '';
  });
  const [pendingInviteToken, setPendingInviteToken] = useState(() => {
    if (typeof window === 'undefined') return '';
    return readPendingInviteToken();
  });
  const inviteRedemptionRef = useRef('');
  const accountTransitionRef = useRef('');
  const importOperationRef = useRef(null);
  const deleteOperationRef = useRef(null);
  const saveOperationRef = useRef(null);
  const previousAccountUidRef = useRef(accountUid);
  const [suppressReleasePromptForFirstRunSession, setSuppressReleasePromptForFirstRunSession] = useState(
    () => shouldShowFirstRunOnboarding(firstRunSnapshot)
      && !hasSeenCurrentRelease(),
  );
  const [firstRunResolved, setFirstRunResolved] = useState(
    () => !suppressReleasePromptForFirstRunSession,
  );
  const [showFirstRunWelcome, setShowFirstRunWelcome] = useState(false);
  const firstRunCompletionRef = useRef(false);
  const [customBgColor, setCustomBgColor] = useState(() => readStorage('google-travel-custom-bg', DEFAULT_APPEARANCE));
  const [exampleTripHidden, setExampleTripHiddenState] = useState(
    () => isExampleTripHidden(),
  );
  const [showWhatsNew, setShowWhatsNew] = useState(false);
  const [showFeatureTour, setShowFeatureTour] = useState(false);
  const [releasePromptDeferred, setReleasePromptDeferred] = useState(false);
  const [pendingFeatureTourRequested, setPendingFeatureTourRequested] = useState(() => hasPendingCurrentReleaseTour());
  const [showTripTourSelection, setShowTripTourSelection] = useState(false);
  const [tourStartBlocked, setTourStartBlocked] = useState(false);
  const [tourOpenError, setTourOpenError] = useState("");
  const [tripTourAvailability, setTripTourAvailability] = useState({
    roomId: null,
    ready: false,
    blockingEditor: false,
    failed: false,
  });
  const [isCheckingAppUpdate, setIsCheckingAppUpdate] = useState(false);
  const isCheckingAppUpdateRef = useRef(false);
  const [isSavingTrip, setIsSavingTrip] = useState(false);
  const [isImporting, setIsImporting] = useState(false);
  const appearanceReturnFocusRef = useRef(null);
  const [showAppearanceDialog, setShowAppearanceDialog] = useState(false);

  const [tripModalMode, setTripModalMode] = useState(null);
  const [tripModalAccountUid, setTripModalAccountUid] = useState('');
  const visibleTripModalMode = (
    accountUid && tripModalAccountUid === accountUid ? tripModalMode : null
  );
  const [showDatePicker, setShowDatePicker] = useState(false);
  const [showImportModal, setShowImportModal] = useState(false);
  const [importModalAccountUid, setImportModalAccountUid] = useState('');
  const visibleImportModal = Boolean(
    showImportModal && accountUid && importModalAccountUid === accountUid,
  );
  const [importInput, setImportInput] = useState("");

  const [newTitle, setNewTitle] = useState("");
  const [newDest, setNewDest] = useState("");
  const [newDestCoords, setNewDestCoords] = useState(null);
  const [newStart, setNewStart] = useState("");
  const [newEnd, setNewEnd] = useState("");
  const [newMembers, setNewMembers] = useState(["自己"]);
  const [newTransport, setNewTransport] = useState("汽車 🚗");
  const [newThemeColor, setNewThemeColor] = useState(DEFAULT_TRIP_COLOR);

  const openLobbyAppearance = useCallback((trigger) => {
    appearanceReturnFocusRef.current = trigger instanceof HTMLElement
      ? trigger
      : document.activeElement;
    setShowAppearanceDialog(true);
  }, []);

  const closeLobbyAppearance = useCallback(() => {
    setShowAppearanceDialog(false);
    window.requestAnimationFrame(() => {
      appearanceReturnFocusRef.current?.focus?.();
    });
  }, []);

  // 用於保留原本已經設定的預算，避免編輯時被洗掉
  const [tempMemberBudgets, setTempMemberBudgets] = useState({});

  const [showAddMember, setShowAddMember] = useState(false);
  const [tempMember, setTempMember] = useState("");
  const [activeRoomId, setActiveRoomId] = useState(null);
  const [activeTripSource, setActiveTripSource] = useState(null);
  const [activeTripAccountUid, setActiveTripAccountUid] = useState('');

  const [offlinePreviewData, setOfflinePreviewData] = useState(null);
  const [offlinePreviewAccountUid, setOfflinePreviewAccountUid] = useState('');
  const visibleOfflinePreviewData = (
    accountUid && offlinePreviewAccountUid === accountUid
      ? offlinePreviewData
      : null
  );
  const [offlineCacheSummaries, setOfflineCacheSummaries] = useState([]);
  const [showFeatureIntroduction, setShowFeatureIntroduction] = useState(false);
  const exampleRepository = useMemo(() => createLocalExampleTripRepository({
    onPersistenceError: () => toastRef.current.error({
      title: LOCAL_EXAMPLE_SAVE_ERROR_MESSAGE,
    }),
  }), []);
  useEffect(() => () => {
    exampleRepository.dispose();
  }, [exampleRepository]);
  const activeRepository = useMemo(() => {
    if (!activeRoomId) return null;
    if (activeTripSource === 'example') return exampleRepository;
    if (activeTripSource !== 'firebase' || !accountUid || activeTripAccountUid !== accountUid) {
      return null;
    }
    if (!db || !storage) return null;
    return createFirebaseTripRepository({
      db,
      storage,
      tripId: activeRoomId,
      cacheOwnerUid: accountUid,
    });
  }, [accountUid, activeRoomId, activeTripAccountUid, activeTripSource, exampleRepository]);
  const canRenderActiveTrip = Boolean(
    activeRoomId
    && (
      activeTripSource === 'example'
      || (
        activeTripSource === 'firebase'
        && accountUid
        && activeTripAccountUid === accountUid
      )
    ),
  );
  useEffect(() => () => {
    if (activeTripSource === 'firebase') activeRepository?.dispose?.();
  }, [activeRepository, activeTripSource]);

  const refreshOfflineCacheSummaries = useCallback(() => {
    setOfflineCacheSummaries(accountUid ? listOfflineTripSummaries(accountUid) : []);
  }, [accountUid]);

  useEffect(() => {
    refreshOfflineCacheSummaries();
  }, [activeRoomId, refreshOfflineCacheSummaries]);

  useEffect(() => {
    if (!accountUid) {
      setHiddenTripIds([]);
      setHiddenTripsOwnerUid('');
      return;
    }
    const stored = readJsonStorage(`google-travel-hidden-trips-v1:${accountUid}`, []);
    setHiddenTripIds(Array.isArray(stored) ? stored.map(String) : []);
    setHiddenTripsOwnerUid(accountUid);
  }, [accountUid]);

  useEffect(() => {
    setMyTrips([]);
    setTripsOwnerUid(accountUid);
  }, [accountUid]);

  useEffect(() => {
    if (!accountUid || hiddenTripsOwnerUid !== accountUid) return;
    writeStorage(
      `google-travel-hidden-trips-v1:${accountUid}`,
      JSON.stringify(hiddenTripIds),
    );
  }, [accountUid, hiddenTripIds, hiddenTripsOwnerUid]);

  useEffect(() => {
    if (authSession.loading) return undefined;
    setTripListError('');
    if (!accountUid || !db) {
      setMyTrips([]);
      setTripsLoading(false);
      return undefined;
    }

    let active = true;
    let refreshId = 0;
    setTripsLoading(true);
    const unsubscribe = onValue(
      dbRef(db, `userTrips/${accountUid}`),
      async (snapshot) => {
        const currentRefreshId = refreshId + 1;
        refreshId = currentRefreshId;
        const index = snapshot.val();
        const allTripIndexEntries = index && typeof index === 'object'
          ? Object.entries(index)
              .filter(([, access]) => (
                ['owner', 'editor'].includes(access?.role)
                && Number.isSafeInteger(Number(access?.aclVersion))
                && Number(access.aclVersion) > 0
              ))
              .map(([roomId, access]) => ({
                roomId: extractRoomId(roomId),
                role: access.role,
                accessStatus: access.status,
                titleSnapshot: String(access.titleSnapshot || '').trim(),
              }))
              .filter((entry) => Boolean(entry.roomId))
          : [];
        const readableRoomIds = new Set(
          allTripIndexEntries
            .filter((entry) => entry.accessStatus === 'active')
            .map((entry) => entry.roomId),
        );
        if (isOnlineRef.current) {
          clearPrivateParking(accountUid, readableRoomIds);
          let removedOfflineData = false;
          listOfflineTripSummaries(accountUid).forEach((summary) => {
            if (readableRoomIds.has(String(summary.roomId))) return;
            const removal = removeOfflineTripSnapshot(summary.roomId, accountUid);
            removedOfflineData = removal?.ok || removedOfflineData;
          });
          if (removedOfflineData) {
            refreshOfflineCacheSummaries();
            setOfflinePreviewData(prev => prev && !readableRoomIds.has(prev.roomId) ? null : prev);
          }
        }

        const tripIndexEntries = allTripIndexEntries.filter((entry) => (
          entry.accessStatus === 'active'
          || (entry.accessStatus === 'deleting' && entry.role === 'owner')
        ));
        try {
          const settledResults = await Promise.allSettled(tripIndexEntries.map(async (entry) => {
            if (entry.accessStatus === 'deleting') {
              return {
                roomId: entry.roomId,
                role: entry.role,
                accessStatus: entry.accessStatus,
                title: entry.titleSnapshot || '刪除中的旅程',
              };
            }
            const metaSnapshot = await get(dbRef(db, `rooms/${entry.roomId}/meta`));
            return metaSnapshot.exists() ? {
              ...metaSnapshot.val(),
              roomId: entry.roomId,
              role: entry.role,
              accessStatus: entry.accessStatus,
            } : null;
          }));
          if (!active || currentRefreshId !== refreshId) return;
          const failedRoomIds = settledResults
            .map((result, index) => (result.status === 'rejected'
              ? tripIndexEntries[index].roomId
              : ''))
            .filter(Boolean);
          setMyTrips((previousTrips) => settledResults
            .map((result, index) => {
              if (result.status === 'fulfilled') return result.value;
              const entry = tripIndexEntries[index];
              const previous = previousTrips.find((trip) => trip.roomId === entry.roomId);
              return {
                ...(previous || {}),
                roomId: entry.roomId,
                role: entry.role,
                accessStatus: 'unavailable',
                title: previous?.title || entry.titleSnapshot || '暫時無法載入的旅程',
              };
            })
            .filter(Boolean));
          setTripsLoading(false);
          setTripListError('');
          if (failedRoomIds.length > 0) {
            console.error('Load some account trips failed:', failedRoomIds);
            toastRef.current.error({
              title: '部分旅程暫時無法載入',
              description: '其他旅程仍可使用；請稍後重試載入失敗的旅程。',
            });
          }
        } catch (error) {
          if (!active || currentRefreshId !== refreshId) return;
          console.error('Load account trips failed:', error);
          setMyTrips([]);
          setTripsLoading(false);
          setTripListError('無法載入帳號旅程，請確認網路連線後重新載入。');
          toastRef.current.error({
            title: '無法載入帳號旅程',
            description: '請確認網路連線後再試。',
          });
        }
      },
      (error) => {
        if (!active) return;
        refreshId += 1;
        console.error('Listen account trips failed:', error);
        setMyTrips([]);
        setTripsLoading(false);
        setTripListError('無法載入帳號旅程，請確認網路連線後重新載入。');
      },
    );

    return () => {
      active = false;
      unsubscribe();
    };
  }, [
    accountUid,
    authSession.loading,
    refreshOfflineCacheSummaries,
    tripListRefreshVersion,
  ]);

  const requireGoogleAccount = useCallback((reason = 'cloud') => {
    if (authSession.loading) {
      toast.info({ title: '正在確認登入狀態' });
      return false;
    }
    if (authSession.user) return true;
    setSignInReason(reason);
    setShowSignInDialog(true);
    return false;
  }, [authSession.loading, authSession.user, toast]);

  const openTripDeletion = useCallback((trip) => {
    if (
      trip?.role !== 'owner'
      || !['active', 'deleting'].includes(trip?.accessStatus)
    ) return;
    setDeleteTripError('');
    setTripPendingDeletion(trip);
    setTripPendingDeletionAccountUid(accountUid);
  }, [accountUid]);

  const closeTripDeletion = useCallback(() => {
    if (isDeletingTrip) return;
    setDeleteTripError('');
    setTripPendingDeletion(null);
    setTripPendingDeletionAccountUid('');
  }, [isDeletingTrip]);

  const handleDeleteTrip = useCallback(async () => {
    const roomId = extractRoomId(visibleTripPendingDeletion?.roomId);
    const requestUid = accountUid;
    if (!roomId || visibleTripPendingDeletion?.role !== 'owner' || isDeletingTrip) return false;
    if (!isOnline) {
      setDeleteTripError('永久刪除需要網路連線，請恢復連線後再試。');
      return false;
    }

    setIsDeletingTrip(true);
    const operation = {};
    deleteOperationRef.current = operation;
    setDeleteTripError('');
    try {
      const result = await tripAccessClient.deleteTrip(roomId);
      if (
        result?.accepted !== true
        || extractRoomId(result?.roomId) !== roomId
        || !String(result?.deletionId || '').trim()
        || !['requested', 'deleting', 'deleted'].includes(result?.state)
      ) {
        throw new Error('旅程刪除要求未被接受，請再次執行。');
      }

      const offlineRemoval = removeOfflineTripSnapshot(roomId, requestUid);
      if (
        currentAccountUidRef.current !== requestUid
        || deleteOperationRef.current !== operation
      ) return true;
      if (offlineRemoval?.ok) {
        refreshOfflineCacheSummaries();
      } else {
        setOfflineCacheSummaries((previous) => previous.filter(
          (summary) => String(summary.roomId) !== roomId,
        ));
      }
      setMyTrips((previous) => previous.map((trip) => (
        String(trip.roomId) === roomId
          ? { ...trip, accessStatus: 'deleting' }
          : trip
      )));
      setHiddenTripIds((previous) => previous.filter((id) => String(id) !== roomId));
      setTripPendingDeletion(null);
      setTripPendingDeletionAccountUid('');
      if (offlineRemoval?.ok) {
        toast.info({
          title: '已送出永久刪除要求',
          description: '系統會先凍結雲端存取，再於背景清除資料；完成後旅程卡片會自動移除。',
        });
      } else {
        toast.error({
          title: '雲端刪除已排入，但離線副本未清除',
          description: '這個裝置目前無法寫入瀏覽器儲存空間。旅程已禁止開啟；請稍後清除本網站資料。',
        });
      }
      return true;
    } catch (error) {
      if (
        currentAccountUidRef.current !== requestUid
        || deleteOperationRef.current !== operation
      ) return false;
      const message = getCallableErrorMessage(error);
      setDeleteTripError(message);
      toast.error({
        title: '旅程刪除尚未完成',
        description: `${message} 未收到處理確認；卡片會保留目前進度，系統與你都可以安全重試。`,
      });
      return false;
    } finally {
      if (deleteOperationRef.current === operation) {
        deleteOperationRef.current = null;
        setIsDeletingTrip(false);
      }
    }
  }, [
    accountUid,
    isDeletingTrip,
    isOnline,
    refreshOfflineCacheSummaries,
    toast,
    tripAccessClient,
    visibleTripPendingDeletion,
  ]);

  const setPendingFeatureTour = useCallback((isPending) => {
    setPendingFeatureTourRequested(Boolean(isPending));
    if (isPending) {
      markCurrentReleaseTourPending();
    } else {
      clearCurrentReleaseTourPending();
    }
  }, []);

  const openTripRoom = useCallback((roomId) => {
    const safeRoomId = extractRoomId(roomId);
    if (!safeRoomId) return false;
    if (!accountUid) {
      requireGoogleAccount('cloud');
      return false;
    }

    if (!isOnline) {
      const hasCache = offlineCacheSummaries.some(s => s.roomId === safeRoomId);
      if (!hasCache) {
        toast.info({
          title: "\u5c1a\u7121\u96e2\u7dda\u8cc7\u6599",
          description: "\u6b64\u65c5\u7a0b\u5c1a\u672a\u5efa\u7acb\u53ef\u7528\u7684\u96e2\u7dda\u5feb\u53d6\uff0c\u8acb\u91cd\u65b0\u9023\u7dda\u5f8c\u958b\u555f\u3002",
        });
        return false;
      }

      const fullSnap = readOfflineTripSnapshot(safeRoomId, accountUid);
      if (!fullSnap) {
        setOfflinePreviewData(null);
        setOfflinePreviewAccountUid('');
        refreshOfflineCacheSummaries();
        toast.info({
          title: "\u5c1a\u7121\u96e2\u7dda\u8cc7\u6599",
          description: "\u96e2\u7dda\u8cc7\u6599\u5df2\u640d\u58de\u3001\u5931\u6548\u6216\u9700\u8981\u91cd\u65b0\u9023\u7dda\u958b\u555f\u3002",
        });
        return false;
      }

      setActiveRoomId(null);
      setActiveTripSource(null);
      setActiveTripAccountUid('');
      setOfflinePreviewData(fullSnap);
      setOfflinePreviewAccountUid(accountUid);
      return true;
    }

    setOfflinePreviewData(null);
    setOfflinePreviewAccountUid('');
    const nextParams = new URLSearchParams(window.location.search);
    nextParams.set('room', safeRoomId);
    if (
      import.meta.env.DEV
      && new URLSearchParams(window.location.search).get('dndDebug') === '1'
    ) {
      nextParams.set('dndDebug', '1');
    }
    window.history.pushState(null, '', `?${nextParams.toString()}`);
    setActiveTripSource('firebase');
    setActiveTripAccountUid(accountUid);
    setActiveRoomId(safeRoomId);
    return true;
  }, [accountUid, isOnline, offlineCacheSummaries, refreshOfflineCacheSummaries, requireGoogleAccount, toast]);

  useEffect(() => {
    if (authSession.loading) return;
    const previousUid = previousAccountUidRef.current;
    previousAccountUidRef.current = accountUid;
    if (!previousUid || previousUid === accountUid) return;
    clearPrivateParking(previousUid);
    accountTransitionRef.current = accountUid;
    setPendingInviteToken('');
    clearPendingInviteToken();
    setIsImporting(false);
    importOperationRef.current = null;
    inviteRedemptionRef.current = '';
    deleteOperationRef.current = null;
    saveOperationRef.current = null;
    setIsDeletingTrip(false);
    setIsSavingTrip(false);
    setOfflinePreviewData(null);
    setOfflinePreviewAccountUid('');
    setActiveRoomId(null);
    setActiveTripSource(null);
    setActiveTripAccountUid('');
    setActiveTripRole('');
    setShowSharingDialog(false);
    setTripPendingDeletion(null);
    setTripPendingDeletionAccountUid('');
    setDeleteTripError('');
    setTripModalMode(null);
    setTripModalAccountUid('');
    setShowAddMember(false);
    setShowDatePicker(false);
    setShowImportModal(false);
    setImportModalAccountUid('');
    setImportInput('');
    setShowSignInDialog(false);
    window.history.replaceState(null, '', window.location.pathname);
  }, [accountUid, authSession.loading]);

  useEffect(() => {
    if (!pendingInviteToken) accountTransitionRef.current = '';
  }, [accountUid, pendingInviteToken]);

  useEffect(() => {
    if (authSession.loading || accountUid || activeTripSource !== 'firebase') return;
    window.history.replaceState(null, '', window.location.pathname);
    setActiveRoomId(null);
    setActiveTripSource(null);
    setActiveTripAccountUid('');
    setActiveTripRole('');
    setShowSharingDialog(false);
    setTripPendingDeletion(null);
    setTripPendingDeletionAccountUid('');
    setDeleteTripError('');
    setTripModalMode(null);
    setTripModalAccountUid('');
    setShowAddMember(false);
    setShowDatePicker(false);
    setShowImportModal(false);
    setImportModalAccountUid('');
    setImportInput('');
    setOfflinePreviewData(null);
    setOfflinePreviewAccountUid('');
  }, [accountUid, activeTripSource, authSession.loading]);

  useEffect(() => {
    if (
      !accountUid
      || !db
      || !activeRoomId
      || activeTripSource !== 'firebase'
      || activeTripAccountUid !== accountUid
    ) {
      setActiveTripRole('');
      return undefined;
    }
    const unsubscribe = onValue(
      dbRef(db, `userTrips/${accountUid}/${activeRoomId}`),
      (snapshot) => {
        const access = snapshot.val();
        if (access?.status === 'active' && ['owner', 'editor'].includes(access?.role)) {
          setActiveTripRole(access.role);
          return;
        }
        const isDeleting = access?.status === 'deleting';
        if (!isOnline && !isDeleting) return;
        removeOfflineTripSnapshot(activeRoomId, accountUid);
        refreshOfflineCacheSummaries();
        setActiveTripRole('');
        setShowSharingDialog(false);
        setActiveRoomId(null);
        setActiveTripSource(null);
        setActiveTripAccountUid('');
        setOfflinePreviewData(null);
        setOfflinePreviewAccountUid('');
        window.history.replaceState(null, '', window.location.pathname);
        if (isDeleting) {
          toastRef.current.info({
            title: '旅程正在永久刪除',
            description: '雲端資料與成員存取權已凍結，完成後會自動從清單移除。',
          });
        } else {
          toastRef.current.error({
            title: '旅程權限已失效',
            description: '請聯絡旅程擁有者恢復權限。',
          });
        }
      },
      (error) => {
        console.error('Listen trip membership failed:', error);
      },
    );
    return unsubscribe;
  }, [
    accountUid,
    activeRoomId,
    activeTripAccountUid,
    activeTripSource,
    isOnline,
    refreshOfflineCacheSummaries,
  ]);

  useEffect(() => {
    if (!pendingInviteToken) return;
    if (authSession.loading) return;
    if (!accountUid) {
      setSignInReason('invite');
      setShowSignInDialog(true);
      return;
    }
    if (!isOnline) {
      toast.info({
        title: '需要網路連線',
        description: '邀請必須在線上驗證，恢復連線後會自動繼續。',
      });
      return;
    }
    if (accountTransitionRef.current === accountUid || inviteRedemptionRef.current) return;
    const requestUid = accountUid;
    const redemptionKey = `${requestUid}:${pendingInviteToken}`;
    const operation = {};
    inviteRedemptionRef.current = redemptionKey;
    importOperationRef.current = operation;
    setIsImporting(true);
    void tripAccessClient.redeemTripInvite(pendingInviteToken)
      .then((result) => {
        if (
          currentAccountUidRef.current !== requestUid
          || inviteRedemptionRef.current !== redemptionKey
          || importOperationRef.current !== operation
        ) return;
        const roomId = extractRoomId(result?.roomId);
        if (!roomId) throw new Error('邀請回應缺少旅程 ID。');
        setPendingInviteToken('');
        clearPendingInviteToken();
        setPendingRoomDeepLink('');
        setShowSignInDialog(false);
        window.history.replaceState(null, '', `?room=${encodeURIComponent(roomId)}`);
        setActiveTripSource('firebase');
        setActiveTripAccountUid(accountUid);
        setActiveRoomId(roomId);
        toast.info({ title: result?.joined ? '已加入旅程' : '已開啟旅程' });
      })
      .catch((error) => {
        if (
          currentAccountUidRef.current !== requestUid
          || inviteRedemptionRef.current !== redemptionKey
          || importOperationRef.current !== operation
        ) return;
        console.error('Redeem trip invite failed:', error);
        setPendingInviteToken('');
        clearPendingInviteToken();
        window.history.replaceState(null, '', window.location.pathname);
        toast.error({
          title: '無法加入旅程',
          description: getCallableErrorMessage(error),
        });
      })
      .finally(() => {
        if (inviteRedemptionRef.current === redemptionKey) inviteRedemptionRef.current = '';
        if (importOperationRef.current === operation) {
          importOperationRef.current = null;
          if (currentAccountUidRef.current === requestUid) setIsImporting(false);
        }
      });
  }, [accountUid, authSession.loading, isOnline, pendingInviteToken, toast, tripAccessClient]);

  useEffect(() => {
    if (!pendingRoomDeepLink || pendingInviteToken || !db) return;
    if (authSession.loading) return;
    if (!accountUid) {
      setSignInReason('cloud');
      setShowSignInDialog(true);
      return;
    }
    let cancelled = false;
    const openAuthorizedRoom = async () => {
      try {
        const snapshot = await get(dbRef(db, `userTrips/${accountUid}/${pendingRoomDeepLink}`));
        const access = snapshot.val();
        if (!access || access.status !== 'active' || !['owner', 'editor'].includes(access.role)) {
          throw new Error('permission-denied');
        }
        if (cancelled) return;
        const roomId = pendingRoomDeepLink;
        setPendingRoomDeepLink('');
        setShowSignInDialog(false);
        openTripRoom(roomId);
      } catch (error) {
        if (cancelled) return;
        console.error('Open room deep link failed:', error);
        setPendingRoomDeepLink('');
        window.history.replaceState(null, '', window.location.pathname);
        toast.error({
          title: '無法開啟旅程',
          description: '你尚未加入此旅程，請向擁有者索取有效邀請連結。',
        });
      }
    };
    void openAuthorizedRoom();
    return () => { cancelled = true; };
  }, [accountUid, authSession.loading, openTripRoom, pendingInviteToken, pendingRoomDeepLink, toast]);

  useEffect(() => {
    writeStorage('google-travel-custom-bg', customBgColor);
  }, [customBgColor]);

  useEffect(() => {
    if (
      suppressReleasePromptForFirstRunSession
      || !firstRunResolved
      || showFirstRunWelcome
      || releasePromptDeferred
      || hasSeenCurrentRelease()
    ) return;
    setShowWhatsNew(true);
  }, [
    firstRunResolved,
    releasePromptDeferred,
    showFirstRunWelcome,
    suppressReleasePromptForFirstRunSession,
  ]);

  useEffect(() => {
    if (
      !suppressReleasePromptForFirstRunSession
      || firstRunResolved
      || authSession.loading
      || tripsLoading
      || tripListError
    ) return;
    // A cloud index entry normally proves returning use. An initial room deep
    // link is the exception: secure seeding/indexing makes that room appear in
    // userTrips before the first-time visitor has actually seen the Lobby.
    if (accountTrips.length > 0 && !firstRunSnapshot.hasRoomDeepLink) {
      setSuppressReleasePromptForFirstRunSession(false);
      setFirstRunResolved(true);
      return;
    }
    if (
      showFirstRunWelcome
      || activeRoomId
      || visibleOfflinePreviewData
      || visibleTripModalMode
      || visibleImportModal
      || showFeatureTour
      || showTripTourSelection
      || pendingRoomDeepLink
      || pendingInviteToken
    ) return;
    const isUxFoundationDemo = import.meta.env.DEV
      && typeof window !== 'undefined'
      && new URLSearchParams(window.location.search).get('uxFoundation') === 'demo';
    if (isUxFoundationDemo) return;
    setShowWhatsNew(false);
    setShowFirstRunWelcome(true);
  }, [
    activeRoomId,
    authSession.loading,
    firstRunResolved,
    firstRunSnapshot.hasRoomDeepLink,
    accountTrips.length,
    visibleOfflinePreviewData,
    pendingInviteToken,
    pendingRoomDeepLink,
    showFeatureTour,
    showFirstRunWelcome,
    visibleImportModal,
    showTripTourSelection,
    suppressReleasePromptForFirstRunSession,
    tripsLoading,
    tripListError,
    visibleTripModalMode,
  ]);

  useEffect(() => {
    const handlePopState = () => {
      const params = new URLSearchParams(window.location.search);
      const roomId = extractRoomId(params.get('room'));
      const inviteToken = captureInviteTokenFromLocation();
      if (!roomId && !inviteToken) {
        setOfflinePreviewData(null);
        setOfflinePreviewAccountUid('');
        setShowFeatureTour(false);
        setShowTripTourSelection(false);
        setTripTourAvailability({
          roomId: null,
          ready: false,
          blockingEditor: false,
          failed: false,
        });
        setPendingFeatureTour(false);
        setActiveRoomId(null);
        setActiveTripSource(null);
        setActiveTripAccountUid('');
      }
      setPendingRoomDeepLink(roomId || '');
      setPendingInviteToken(inviteToken || '');
    };
    window.addEventListener('popstate', handlePopState);
    return () => window.removeEventListener('popstate', handlePopState);
  }, [setPendingFeatureTour]);

  const handleUpdateTripMeta = useCallback((roomId, meta) => {
    if (!roomId || !meta) return;
    if (roomId === LOCAL_EXAMPLE_TRIP_ID) return;
    setMyTrips((previousTrips) => {
      const index = previousTrips.findIndex((trip) => trip.roomId === roomId);
      if (index === -1) return previousTrips;

      const current = previousTrips[index];
      const nextTrip = {
        ...current,
        ...meta,
        roomId,
        role: current.role,
        accessStatus: current.accessStatus,
      };
      if (JSON.stringify(current) === JSON.stringify(nextTrip)) return previousTrips;

      const nextTrips = [...previousTrips];
      nextTrips[index] = nextTrip;
      return nextTrips;
    });
  }, []);

  const handleImportTrip = async () => {
    if (!requireGoogleAccount('invite')) return;
    const requestUid = accountUid;
    if (!isOnline) {
      toast.error({
        title: '目前離線',
        description: '請恢復網路連線後再試。',
      });
      return;
    }

    const inviteToken = extractInviteToken(importInput);
    if (!inviteToken) {
      toast.error({
        title: '邀請連結格式不正確',
        description: '請貼上擁有者提供、包含 invite 參數的完整連結。',
      });
      return;
    }

    const operation = {};
    importOperationRef.current = operation;
    setIsImporting(true);
    try {
      const result = await tripAccessClient.redeemTripInvite(inviteToken);
      if (
        currentAccountUidRef.current !== requestUid
        || importOperationRef.current !== operation
      ) return;
      const targetRoomId = extractRoomId(result?.roomId);
      if (!targetRoomId) throw new Error('邀請回應缺少旅程 ID。');
      setShowImportModal(false);
      setImportModalAccountUid('');
      setImportInput("");
      window.history.replaceState(null, '', `?room=${encodeURIComponent(targetRoomId)}`);
      setActiveTripSource('firebase');
      setActiveTripAccountUid(accountUid);
      setActiveRoomId(targetRoomId);
      toast.info({ title: result?.joined ? '已加入旅程' : '已開啟旅程' });
    } catch (error) {
      if (
        currentAccountUidRef.current !== requestUid
        || importOperationRef.current !== operation
      ) return;
      console.error("Import trip failed:", error);
      toast.error({ title: '無法加入旅程', description: getCallableErrorMessage(error) });
    } finally {
      if (importOperationRef.current === operation) {
        importOperationRef.current = null;
        if (currentAccountUidRef.current === requestUid) setIsImporting(false);
      }
    }
  };

  const openCreateModal = useCallback(() => {
    if (!requireGoogleAccount('cloud')) return;
    setNewTitle(""); setNewDest(""); setNewDestCoords(null); setNewStart(""); setNewEnd("");
    setNewMembers(["自己"]); setTempMemberBudgets({"自己": 10000});
    setNewTransport("汽車 🚗"); setNewThemeColor(DEFAULT_TRIP_COLOR);
    setTripModalMode('create');
    setTripModalAccountUid(accountUid);
  }, [accountUid, requireGoogleAccount]);

  const openImportModal = useCallback(() => {
    if (!requireGoogleAccount('invite')) return;
    setShowImportModal(true);
    setImportModalAccountUid(accountUid);
  }, [accountUid, requireGoogleAccount]);

  const openBuiltInDemo = useCallback(async () => {
    if (exampleTripHidden) {
      try {
        await exampleRepository.restoreCurrentTemplate();
        setExampleTripHidden(false);
        setExampleTripHiddenState(false);
      } catch (error) {
        console.error('Restore example trip failed:', error);
        toast.error({ title: LOCAL_EXAMPLE_SAVE_ERROR_MESSAGE });
        return;
      }
    }
    setShowWhatsNew(false);
    setShowFeatureIntroduction(false);
    setOfflinePreviewData(null);
    setOfflinePreviewAccountUid('');
    window.history.pushState(null, '', window.location.pathname);
    setActiveTripSource('example');
    setActiveTripAccountUid('');
    setActiveRoomId(LOCAL_EXAMPLE_TRIP_ID);
  }, [exampleRepository, exampleTripHidden, toast]);

  const handleRemoveBuiltInDemo = useCallback(async () => {
    const ok = await confirm({
      title: '從這台裝置的大廳移除示範旅程？',
      description: '這會清除示範旅程在此裝置上的修改內容。正式旅程不受影響。',
      confirmLabel: '從大廳移除',
      cancelLabel: '取消',
      danger: true,
    });
    if (!ok) return;
    try {
      await exampleRepository.removeLocalData();
      setExampleTripHidden(true);
      setExampleTripHiddenState(true);
      toast.success({ title: '已從大廳移除示範旅程' });
    } catch (error) {
      console.error('Remove example trip failed:', error);
      toast.error({ title: LOCAL_EXAMPLE_SAVE_ERROR_MESSAGE });
    }
  }, [confirm, exampleRepository, toast]);

  const handleRestoreBuiltInDemo = useCallback(async (trigger) => {
    try {
      await exampleRepository.restoreCurrentTemplate();
      setExampleTripHidden(false);
      setExampleTripHiddenState(false);
      toast.success({ title: '已恢復示範旅程' });
      window.requestAnimationFrame(() => trigger?.focus?.());
    } catch (error) {
      console.error('Restore example trip failed:', error);
      toast.error({ title: LOCAL_EXAMPLE_SAVE_ERROR_MESSAGE });
    }
  }, [exampleRepository, toast]);

  const handleResetBuiltInDemo = useCallback(async () => {
    if (!window.confirm('確定要清除目前修改，並恢復原始內容嗎？')) return;
    try {
      await exampleRepository.reset();
      toast.success({ title: '已恢復原始內容' });
    } catch (error) {
      console.error('Reset example trip failed:', error);
      toast.error({ title: LOCAL_EXAMPLE_SAVE_ERROR_MESSAGE });
    }
  }, [exampleRepository, toast]);

  const openFeatureIntroduction = useCallback(() => {
    setShowWhatsNew(false);
    setShowFeatureIntroduction(true);
  }, []);

  const closeFeatureIntroduction = useCallback(() => {
    setShowFeatureIntroduction(false);
  }, []);

  const completeFirstRunOnboarding = useCallback((action) => {
    if (firstRunCompletionRef.current) return;
    firstRunCompletionRef.current = true;
    markFirstRunOnboardingSeen();
    setFirstRunResolved(true);
    setShowFirstRunWelcome(false);

    if (action === 'demo') openBuiltInDemo('overview');
    if (action === 'create') openCreateModal();
  }, [openBuiltInDemo, openCreateModal]);

  const fillEmulatorRequiredFields = () => {
    const start = new Date();
    start.setDate(start.getDate() + 1);

    const end = new Date(start);
    end.setDate(end.getDate() + 2);

    setNewDest("台北市（Emulator 測試）");
    setNewDestCoords({ lat: 25.033, lng: 121.5654 });
    setNewStart(formatDateForInput(start));
    setNewEnd(formatDateForInput(end));
  };

  const openEditModal = (e, trip) => {
    e.stopPropagation();
    setNewTitle(trip.title || ""); setNewDest(trip.destination || "");
    setNewDestCoords(isValidCoordinates(trip.destLat, trip.destLng)
      ? { lat: Number(trip.destLat), lng: Number(trip.destLng) }
      : null);
    setNewStart(trip.startDate); setNewEnd(trip.endDate);
    setNewMembers(Array.isArray(trip.members) ? trip.members : ["自己"]);
    setTempMemberBudgets(trip.memberBudgets || {});
    setNewTransport(trip.transport || "汽車 🚗"); setNewThemeColor(trip.themeColor || DEFAULT_TRIP_COLOR);
    setTripModalMode(trip.roomId);
    setTripModalAccountUid(accountUid);
  };

  const handleSaveTripModal = async () => {
    if (!isOnline) {
      toast.error({
        title: '目前離線',
        description: '請恢復網路連線後再試。',
      });
      return;
    }

    const title = String(newTitle).trim();
    const destination = String(newDest).trim();
    const members = normalizeMembers(newMembers);
    const diffDays = getInclusiveDayCount(newStart, newEnd);

    if (!title || !newStart || !newEnd) {
      alert("請填寫完整的名稱與日期區間！");
      return;
    }
    if (!destination || !isValidCoordinates(newDestCoords)) {
      alert("🌍 請務必從下拉選單選擇精確目的地！");
      return;
    }
    if (diffDays < 1 || diffDays > 30) {
      alert("日期區間錯誤：回程不得早於出發日，且最長為 30 天！");
      return;
    }
    if (!db) {
      alert("⚠️ Firebase 尚未設定，無法建立或更新雲端旅程！");
      return;
    }

    const finalBudgets = Object.fromEntries(
      members.map((member) => {
        const value = Number(tempMemberBudgets[member]);
        return [member, Number.isFinite(value) && value >= 0 ? value : 10000];
      })
    );

    const newMeta = {
      title,
      destination,
      destLat: Number(newDestCoords.lat),
      destLng: Number(newDestCoords.lng),
      startDate: String(newStart),
      endDate: String(newEnd),
      members,
      memberBudgets: finalBudgets,
      transport: String(newTransport),
      themeColor: String(newThemeColor),
      updatedAt: Date.now(),
    };
    const requestUid = accountUid;

    setIsSavingTrip(true);
    const operation = {};
    saveOperationRef.current = operation;
    try {
      if (visibleTripModalMode === 'create') {
        if (!requireGoogleAccount('cloud')) return;
        const newRoomId = generateId();
        const result = await tripAccessClient.createTrip({ roomId: newRoomId, meta: newMeta });
        if (
          currentAccountUidRef.current !== requestUid
          || saveOperationRef.current !== operation
        ) return;
        setMyTrips((previousTrips) => [
          ...previousTrips.filter((trip) => trip.roomId !== newRoomId),
          {
            ...(result?.meta || newMeta),
            roomId: newRoomId,
            role: 'owner',
            accessStatus: 'active',
          },
        ]);
        setHiddenTripIds((previous) => previous.filter((roomId) => roomId !== newRoomId));
        setTripModalMode(null);
        setTripModalAccountUid('');
        window.history.pushState(null, '', `?room=${encodeURIComponent(newRoomId)}`);
        setActiveTripSource('firebase');
        setActiveTripAccountUid(accountUid);
        setActiveRoomId(newRoomId);
      } else {
        const roomId = extractRoomId(visibleTripModalMode);
        if (!roomId) throw new Error("Invalid room ID");
        // update() 只更新指定欄位，不會刪除既有 dayThemes。
        await update(dbRef(db, `rooms/${roomId}/meta`), newMeta);
        if (
          currentAccountUidRef.current !== requestUid
          || saveOperationRef.current !== operation
        ) return;
        setMyTrips((previousTrips) =>
          previousTrips.map((trip) => trip.roomId === roomId ? { ...trip, ...newMeta, roomId } : trip)
        );
        setTripModalMode(null);
        setTripModalAccountUid('');
      }
    } catch (error) {
      if (
        currentAccountUidRef.current !== requestUid
        || saveOperationRef.current !== operation
      ) return;
      console.error("Save trip failed:", error);
      toast.error({
        title: '旅程儲存失敗',
        description: visibleTripModalMode === 'create'
          ? getCallableErrorMessage(error)
          : '請檢查網路連線或旅程權限後再試。',
      });
    } finally {
      if (saveOperationRef.current === operation) {
        saveOperationRef.current = null;
        setIsSavingTrip(false);
      }
    }
  };

  const closeTrip = () => {
    const nextParams = new URLSearchParams(window.location.search);
    nextParams.delete('room');
    window.history.pushState(null, '', `${window.location.pathname}${nextParams.size ? `?${nextParams}` : ''}`);
    setShowFeatureTour(false);
    setShowTripTourSelection(false);
    setTripTourAvailability({
      roomId: null,
      ready: false,
      blockingEditor: false,
      failed: false,
    });
    setPendingFeatureTour(false);
    setActiveTripSource(null);
    setActiveTripAccountUid('');
    setActiveRoomId(null);
    setActiveTripRole('');
    setShowSharingDialog(false);
    setOfflinePreviewData(null);
    setOfflinePreviewAccountUid('');
  };

  const openReleaseNotes = useCallback(() => {
    setShowWhatsNew(true);
  }, []);

  const handleCheckAppUpdate = useCallback(async () => {
    if (!isOnline) {
      toast.error({
        title: '目前離線',
        description: '請恢復網路連線後再試。',
      });
      return;
    }

    if (isCheckingAppUpdateRef.current) return;

    isCheckingAppUpdateRef.current = true;
    setIsCheckingAppUpdate(true);

    try {
      const result = await checkForPwaUpdate({ forceReveal: true });

      if (result.status === 'update-available') {
        return;
      }

      if (result.status === 'up-to-date') {
        toast.info({
          title: '已是最新版本',
        });
        return;
      }

      if (result.status === 'checking') {
        return;
      }

      toast.error({
        title: '無法檢查更新',
      });
    } catch (error) {
      console.error('Manual app update check failed:', error);
      toast.error({
        title: '無法檢查更新',
      });
    } finally {
      isCheckingAppUpdateRef.current = false;
      setIsCheckingAppUpdate(false);
    }
  }, [toast, isOnline]);

  const closeReleaseNotes = useCallback(() => {
    setShowWhatsNew(false);
  }, []);

  const chooseTripForPendingTour = useCallback((trip) => {
    const roomId = extractRoomId(trip?.roomId);
    if (!roomId) {
      setTourOpenError("無法開啟此旅程，請選擇其他旅程。");
      setPendingFeatureTour(false);
      setShowTripTourSelection(false);
      return;
    }

    setTourOpenError("");
    setShowTripTourSelection(false);
    setPendingFeatureTour(true);
    openTripRoom(roomId);
  }, [openTripRoom, setPendingFeatureTour]);

  const startFeatureTour = useCallback(() => {
    markCurrentReleaseSeen();
    setShowWhatsNew(false);
    setTourOpenError("");

    if (!activeRoomId) {
      if (activeVisibleTrips.length === 0) {
        setPendingFeatureTour(false);
        setShowTripTourSelection(false);
        openCreateModal();
        return;
      }

      setPendingFeatureTour(true);
      if (activeVisibleTrips.length === 1) {
        setShowTripTourSelection(false);
        chooseTripForPendingTour(activeVisibleTrips[0]);
      } else {
        setShowTripTourSelection(true);
      }
      return;
    }

    if (tripTourAvailability.blockingEditor) {
      setPendingFeatureTour(false);
      setTourStartBlocked(true);
      return;
    }

    if (
      tripTourAvailability.ready
      && tripTourAvailability.roomId === activeRoomId
    ) {
      setPendingFeatureTour(false);
      setShowFeatureTour(true);
      return;
    }

    setPendingFeatureTour(true);
  }, [
    activeRoomId,
    chooseTripForPendingTour,
    activeVisibleTrips,
    openCreateModal,
    setPendingFeatureTour,
    tripTourAvailability,
  ]);

  const cancelPendingFeatureTour = useCallback(() => {
    setPendingFeatureTour(false);
    setShowTripTourSelection(false);
  }, [setPendingFeatureTour]);

  const remindLaterRelease = useCallback(() => {
    setReleasePromptDeferred(true);
    setShowWhatsNew(false);
  }, []);

  const dismissCurrentRelease = useCallback(() => {
    markCurrentReleaseSeen();
    setShowWhatsNew(false);
  }, []);

  const closeFeatureTour = useCallback(() => {
    markCurrentReleaseSeen();
    setPendingFeatureTour(false);
    setShowFeatureTour(false);
  }, [setPendingFeatureTour]);

  useEffect(() => {
    if (!pendingFeatureTourRequested || !activeRoomId || showFeatureTour) return;
    if (tripTourAvailability.roomId !== activeRoomId) return;

    if (tripTourAvailability.failed) {
      setTourOpenError("無法開啟此旅程，請選擇其他旅程。");
      setPendingFeatureTour(false);
      return;
    }

    if (!tripTourAvailability.ready) return;

    if (tripTourAvailability.blockingEditor) {
      setPendingFeatureTour(false);
      setTourStartBlocked(true);
      return;
    }

    setPendingFeatureTour(false);
    setShowFeatureTour(true);
  }, [
    activeRoomId,
    pendingFeatureTourRequested,
    setPendingFeatureTour,
    showFeatureTour,
    tripTourAvailability,
  ]);

  const t = useMemo(() => getThemeClasses(customBgColor), [customBgColor]);
  useTravelThemeTone(canRenderActiveTrip && !showFirstRunWelcome ? null : t.isLight);
  const showUxFoundationDemo = import.meta.env.DEV
    && typeof window !== 'undefined'
    && new URLSearchParams(window.location.search).get('uxFoundation') === 'demo';
  const hasTrips = visibleTrips.length > 0;
  const canRecordTrip = (trip) => trip.accessStatus === 'active' && !journal.deletedMemories?.[trip.roomId];
  const recordTrip = (trip) => setArchiveRequest({ uid: accountUid, trip });
  const lobbyLoading = authSession.loading || tripsLoading || journal.loading || Boolean(accountUid && tripsOwnerUid !== accountUid);
  const visibleTripListError = accountUid && tripsOwnerUid === accountUid ? tripListError : '';
  const accountTripContext = lobbyLoading
    ? '正在載入旅程'
    : visibleTripListError ? '旅程清單載入失敗' : `${accountTrips.length} 趟雲端旅程`;
  const summaryLoadingPlaceholder = (
    <div
      data-testid="lobby-next-trip-summary-loading"
      aria-hidden="true"
      className={`pointer-events-none min-h-28 w-full rounded-2xl border ${t.isLight ? 'border-blue-200/70 bg-blue-50/60' : 'border-blue-300/20 bg-slate-950/55'}`}
    />
  );
  const hasOpenableTrips = activeVisibleTrips.length > 0;
  const lobbyTodayKey = useLobbyTodayKey(!activeRoomId && !visibleOfflinePreviewData);
  const lobbyTripSummary = useMemo(
    () => selectLobbyTripSummary(activeVisibleTrips, { now: lobbyTodayKey }),
    [activeVisibleTrips, lobbyTodayKey],
  );
  const tourCtaMode = activeRoomId
    ? 'trip'
    : (hasOpenableTrips ? 'lobby-trips' : 'lobby-empty');
  // First-entry companion selection owns focus before an unread release.
  // Reuse trip readiness so two independent modal traps never compete.
  const releaseCanOpen = !canRenderActiveTrip || Boolean(
    tripTourAvailability.roomId === activeRoomId
    && (tripTourAvailability.ready || tripTourAvailability.failed)
  );
  const releaseExperience = showFirstRunWelcome ? null : (
    <>
      {showWhatsNew && releaseCanOpen ? (
        <WhatsNewDialog
          notes={CURRENT_RELEASE_NOTES}
          t={t}
          tourCtaMode={tourCtaMode}
          onStartTour={startFeatureTour}
          onRemindLater={remindLaterRelease}
          onDismissVersion={dismissCurrentRelease}
          onClose={closeReleaseNotes}
        />
      ) : null}
      {tourStartBlocked ? (
        <div
          data-testid="feature-tour-editing-blocked"
          className="fixed inset-0 z-10045 flex items-center justify-center bg-slate-950/65 p-4"
        >
          <section
            role="dialog"
            aria-modal="true"
            aria-labelledby="feature-tour-editing-blocked-title"
            className={`w-full max-w-md rounded-3xl border p-6 shadow-2xl ${t.modalBg} ${t.cardBorder}`}
          >
            <h2 id="feature-tour-editing-blocked-title" className={`text-xl font-black ${t.mainText}`}>
              先完成目前編輯
            </h2>
            <p className={`mt-2 text-sm font-bold leading-6 ${t.subText}`}>
              請先儲存或關閉目前的編輯內容，再開始功能導覽。
            </p>
            <div className="mt-5 grid gap-2 sm:grid-cols-2">
              <button
                type="button"
                data-testid="feature-tour-continue-editing"
                onClick={() => setTourStartBlocked(false)}
                className={`min-h-11 rounded-xl border px-4 text-sm font-black ${t.cardBg} ${t.cardBorder} ${t.mainText}`}
              >
                繼續編輯
              </button>
              <button
                type="button"
                data-testid="feature-tour-dismiss-blocked"
                onClick={() => setTourStartBlocked(false)}
                className="min-h-11 rounded-xl bg-blue-600 px-4 text-sm font-black text-white shadow-lg shadow-blue-500/25"
              >
                關閉導覽提示
              </button>
            </div>
          </section>
        </div>
      ) : null}
      {showFeatureTour ? <FeatureTour t={t} onClose={closeFeatureTour} /> : null}
    </>
  );

  const closeSignInDialog = () => {
    setShowSignInDialog(false);
    if (pendingInviteToken || pendingRoomDeepLink) {
      setPendingInviteToken('');
      clearPendingInviteToken();
      setPendingRoomDeepLink('');
      window.history.replaceState(null, '', window.location.pathname);
    }
  };

  if (showUxFoundationDemo && UXFoundationDemo) {
    return (
      <Suspense fallback={<div className="fixed inset-0 flex items-center justify-center bg-slate-950 text-white font-bold">載入 UX Foundation Demo...</div>}>
        <UXFoundationDemo />
      </Suspense>
    );
  }

  if (pendingRoomDeepLink && !activeRoomId && !visibleOfflinePreviewData) return (
    <>
      <main
        data-testid="trip-access-loading"
        role="status"
        aria-live="polite"
        aria-label="正在確認旅程存取權"
        style={{ backgroundColor: customBgColor }}
        className={`fixed inset-0 flex w-full max-w-[100vw] items-center justify-center overflow-hidden p-6 font-sans ${t.mainText}`}
      >
        <div className={`w-full max-w-sm rounded-3xl border p-7 text-center shadow-2xl backdrop-blur-xl ${t.headerBg} ${t.cardBorder}`}>
          <div
            aria-hidden="true"
            className="mx-auto flex h-14 w-14 items-center justify-center rounded-2xl bg-blue-600 text-white shadow-lg shadow-blue-600/25 motion-safe:animate-pulse"
          >
            <Icon name="plane" size={28} strokeWidth={2} />
          </div>
          <p className="mt-5 text-lg font-black">正在確認旅程存取權</p>
          <p className={`mt-2 text-sm font-semibold leading-6 ${t.subText}`}>
            驗證 Google 帳號與旅程權限後，會直接開啟旅程。
          </p>
        </div>
      </main>
      <OfflineBanner isOnline={isOnline} mode="lobby" />
      <SignInDialog
        open={showSignInDialog}
        reason={signInReason}
        busy={authSession.busy}
        error={authSession.error}
        onSignIn={authSession.signInWithGoogle}
        onClose={closeSignInDialog}
        t={t}
      />
    </>
  );

  if (visibleOfflinePreviewData && !showFirstRunWelcome) return (
    <>
      <OfflineTripPreview accountUid={accountUid}
        summary={visibleOfflinePreviewData}
        isOnline={isOnline}
        onBack={() => {
          setOfflinePreviewData(null);
          setOfflinePreviewAccountUid('');
        }}
        onClearCache={async () => {
          const ok = await confirm({
            title: "\u6e05\u9664\u672c\u88dd\u7f6e\u96e2\u7dda\u8cc7\u6599\uff1f",
            description: "\u53ea\u6703\u522a\u9664\u6b64\u88dd\u7f6e\u4e0a\u7684\u96e2\u7dda\u5feb\u53d6\uff0c\u4e0d\u6703\u522a\u9664\u96f2\u7aef\u65c5\u7a0b\u8cc7\u6599\u3002",
            confirmText: "\u6e05\u9664",
            cancelText: "\u53d6\u6d88",
          });
          if (!ok) return;

          const res = await removeOfflineTripSnapshot(visibleOfflinePreviewData.roomId, accountUid, { waitForFiles: true });
          if (res?.ok) {
            refreshOfflineCacheSummaries();
            setOfflinePreviewData(null);
            setOfflinePreviewAccountUid('');
            toast.info({ title: "\u5df2\u6e05\u9664\u96e2\u7dda\u8cc7\u6599" });
            return;
          }

          toast.error({
            title: "\u6e05\u9664\u96e2\u7dda\u8cc7\u6599\u5931\u6557",
            description: "\u8acb\u7a0d\u5f8c\u518d\u8a66\uff0c\u6216\u91cd\u65b0\u9023\u7dda\u5f8c\u958b\u555f\u65c5\u7a0b\u3002",
          });
        }}
        onOpenOnline={() => {
          if (!isOnline) return;
          const id = visibleOfflinePreviewData.roomId;
          setOfflinePreviewData(null);
          setOfflinePreviewAccountUid('');
          openTripRoom(id);
        }}
      />
      <OfflineBanner isOnline={isOnline} mode="offline-preview" />
      {releaseExperience}
    </>
  );

  if (canRenderActiveTrip && !showFirstRunWelcome) return (
    <>
    <APIProvider apiKey={API_KEY}>
      <span
        data-testid="trip-route-context"
        data-room-id={String(activeRoomId)}
        data-database-namespace={activeTripSource === 'firebase' ? FIREBASE_DATABASE_NAMESPACE : ''}
        data-trip-source={String(activeTripSource || '')}
        className="sr-only"
      >
        旅程已開啟
      </span>
      <Suspense fallback={<div className="fixed inset-0 flex items-center justify-center bg-slate-950 text-white font-bold">載入旅程模組中...</div>}>
        <TripDetail
          key={JSON.stringify([activeTripSource, activeTripSource === 'firebase' ? accountUid : '', activeRoomId])}
          tripId={activeRoomId}
          repository={activeRepository}
          capabilities={activeRepository?.getCapabilities?.()}
          onBack={closeTrip}
          journal={activeTripSource === 'firebase' ? journal : null}
          onRecordJourney={activeTripSource === 'firebase' && !journal.deletedMemories?.[activeRoomId] ? (visits) => {
            const trip = accountTrips.find(entry => entry.roomId === activeRoomId);
            if (!trip || !canRecordTrip(trip)) {
              toast.error({ title: '這趟旅程尚未同步，請稍後再試。' });
              return;
            }
            closeTrip();
            recordTrip({ ...trip, journeyVisits: visits });
          } : null}
          onUpdateTripMeta={handleUpdateTripMeta}
          onOpenReleaseNotes={openReleaseNotes}
          onOpenFeatureIntroduction={openFeatureIntroduction}
          onStartFeatureTour={startFeatureTour}
          onCheckUpdates={handleCheckAppUpdate}
          isCheckingUpdates={isCheckingAppUpdate}
          onTourAvailabilityChange={setTripTourAvailability}
          isOnline={isOnline}
          tripAccessRole={activeTripRole}
          onOpenSharing={(trigger) => {
            sharingReturnFocusRef.current = trigger;
            setShowSharingDialog(true);
          }}
          accountUser={authSession.user}
          authLoading={authSession.loading}
          authBusy={authSession.busy}
          authError={authSession.error}
          onSignIn={authSession.signInWithGoogle}
          onSignOut={authSession.signOut}
        />
      </Suspense>
    </APIProvider>
    <TripSharingDialog
      key={`${accountUid}:${activeRoomId}:${activeTripRole}`}
      open={showSharingDialog}
      returnFocusTarget={sharingReturnFocusRef.current}
      roomId={activeRoomId}
      role={activeTripRole}
      onClose={() => setShowSharingDialog(false)}
      t={t}
    />
    <OfflineBanner isOnline={isOnline} mode={activeTripSource === 'example' ? 'local-example' : 'cloud'} aboveNavigation />
    {releaseExperience}
    </>
  );

  return (
    <>
    <div data-testid="travel-lobby" data-edition={journalView !== 'trips' ? (t.isLight ? 'light' : 'dark') : undefined} style={journalView === 'trips' ? { backgroundColor: customBgColor } : undefined} className={`fixed inset-0 flex w-full max-w-[100vw] flex-col overflow-x-hidden overscroll-none font-sans transition-colors duration-500 ${t.mainText}`}>
      <div ref={journalScroll} className="lobby-scroll mx-auto w-full max-w-6xl overflow-y-auto">
        <header className="mb-3 grid gap-3 md:mb-4">
          <div className="flex min-w-0 items-center justify-between gap-3">
            <div className="flex min-w-0 items-center gap-3">
              <div aria-hidden="true" className="lobby-brand-mark grid shrink-0 place-items-center">
                <Icon name="plane" size={26} strokeWidth={2} />
              </div>
              <div className="min-w-0">
                <h1 className="text-lg font-bold leading-normal tracking-tight md:text-2xl">智の旅行</h1>
                <p data-testid="lobby-account-status" className={`mt-0.5 truncate text-xs font-semibold ${t.subText}`}>
                  {authSession.loading ? '正在確認 Google 帳號…'
                    : authSession.user
                      ? visibleTripListError || journalView !== 'trips'
                        ? authSession.user.displayName || 'Google 使用者'
                        : `${authSession.user.displayName || 'Google 使用者'} · ${accountTripContext}`
                      : 'Google 未登入 · 示範模式'}
                </p>
              </div>
            </div>
            <div className="shrink-0">
              <AppSettingsMenu
                key={activeRoomId || 'lobby-settings'}
                t={t}
                version={CURRENT_RELEASE_NOTES.version}
                onOpenAppearance={openLobbyAppearance}
                onOpenReleaseNotes={openReleaseNotes}
                onOpenFeatureIntroduction={openFeatureIntroduction}
                onStartFeatureTour={startFeatureTour}
                showDemoEntry
                onOpenDemo={exampleTripHidden ? handleRestoreBuiltInDemo : openBuiltInDemo}
                demoEntryLabel={exampleTripHidden ? '恢復示範旅程' : '查看示範旅程'}
                onCheckUpdates={handleCheckAppUpdate}
                isCheckingUpdates={isCheckingAppUpdate}
                accountNode={(
                  <AccountSection
                    user={authSession.user}
                    loading={authSession.loading}
                    busy={authSession.busy}
                    error={authSession.error}
                    onSignIn={authSession.signInWithGoogle}
                    onSwitchAccount={authSession.signInWithGoogle}
                    onSignOut={authSession.signOut}
                    contextLabel={accountTripContext}
                    t={t}
                  />
                )}
              />
            </div>
          </div>
          {journalView === 'trips' && (lobbyLoading || hasTrips) ? (
            <div className="flex flex-col gap-2.5 md:flex-row md:items-center md:justify-between">
              {lobbyLoading || (!visibleTripListError && lobbyTripSummary) ? <div className="min-w-0 md:w-full md:max-w-md">
                {lobbyLoading ? summaryLoadingPlaceholder : <Suspense fallback={summaryLoadingPlaceholder}>
                  <LobbyNextTripSummary mode={t.isLight ? 'light' : 'dark'} summary={lobbyTripSummary}
                    onOpen={() => openTripRoom(lobbyTripSummary.roomId)} />
                </Suspense>}
              </div> : null}
              {hasTrips ? <div className="order-first grid grid-cols-[repeat(auto-fit,minmax(min(100%,8.5rem),1fr))] gap-2 md:order-last md:ml-auto md:flex">
                <Button
                  data-testid="create-trip-button"
                  onClick={openCreateModal}
                  variant="primary"
                  leadingIcon={<Icon name="plus" />}
                  className="min-w-0 w-full md:w-auto md:min-w-40"
                >
                  <span className="whitespace-nowrap">建立新旅程</span>
                </Button>
                <Button
                  data-testid="import-trip-button"
                  onClick={openImportModal}
                  variant="themed"
                  leadingIcon={<Icon name="users" />}
                  className="min-w-0 w-full md:w-auto md:min-w-40 border-transparent bg-[var(--travel-wash)] text-[var(--travel-link)] hover:brightness-95"
                >
                  <span className="whitespace-nowrap">加入旅程</span>
                </Button>
              </div> : null}
            </div>
          ) : null}
        </header>

        <nav aria-label="旅行紀錄" className="travel-dock journal-nav" data-tone={t.isLight ? 'light' : 'dark'}>
          {[['trips', '我的旅程', 'bag'], ['memories', '旅行回憶', 'book'], ['footprints', '我的足跡', 'location'], ['collections', '我的收藏', 'bookmark']].map(([view, label, icon]) => (
            <button type="button" key={view} ref={journalView === view ? activeJournalTab : undefined}
              aria-label={label} aria-current={journalView === view ? 'page' : undefined} onClick={() => navigateJournal({ view }, { root: true })}>
              <Icon name={icon} size={20} /><span>{{ trips: '旅程', memories: '回憶', footprints: '足跡', collections: '收藏' }[view]}</span>
            </button>
          ))}
        </nav>
        {journalView !== 'trips' || archiveTrip ? <Suspense fallback={journalView !== 'trips' ? <p role="status">正在展開旅行紀錄…</p> : null}>
          <APIProvider apiKey={API_KEY}>
            <TravelJournal
              key={accountUid} accountUid={accountUid} view={journalView} route={journalRoute}
              navigate={navigateJournal} onBack={journalBack} journal={journal} trips={accountTrips} isOnline={isOnline}
              eligibleTrips={visibleTrips.filter(canRecordTrip)}
              tripListStatus={lobbyLoading ? '正在載入旅程…' : visibleTripListError}
              onRecordTrip={recordTrip} archiveTrip={archiveTrip} onCloseArchive={closeArchive}
              onOpenTrip={openTripRoom}
              onRestore={(roomId) => setHiddenTripIds((ids) => ids.filter((id) => id !== roomId))}
              onSignIn={() => requireGoogleAccount('cloud')} t={t}
            />
          </APIProvider>
        </Suspense> : null}
        {journalView === 'trips' ? <>
        {journal.error ? <div role="alert" className="journal-error mb-4">{journal.error}<Button onClick={journal.retry}>重新載入回憶</Button></div> : null}

        {showTripTourSelection && activeVisibleTrips.length > 0 ? (
          <section
            data-testid="trip-tour-selection"
            className={`mb-6 rounded-3xl border p-4 shadow-xl ${t.cardBg} ${t.cardBorder}`}
          >
            <div className="flex flex-col gap-3 md:flex-row md:items-center md:justify-between">
              <div>
                <h2 className={`text-lg font-black ${t.mainText}`}>選擇要用來導覽的旅程</h2>
                <p data-testid="pending-tour-message" className={`mt-1 text-sm font-bold ${t.subText}`}>
                  請選擇一個旅程開始導覽；進入旅程並載入完成後會自動開始。
                </p>
              </div>
              <button
                type="button"
                data-testid="pending-tour-cancel"
                onClick={cancelPendingFeatureTour}
                className={`min-h-11 rounded-xl border px-4 text-sm font-black ${t.cardBg} ${t.cardBorder} ${t.mainText}`}
              >
                取消導覽
              </button>
            </div>
            <div className="mt-4 grid gap-2 md:grid-cols-2">
              {activeVisibleTrips.map((trip) => (
                <button
                  key={`tour-select-${String(trip.roomId)}`}
                  type="button"
                  data-testid="trip-tour-selection-option"
                  data-room-id={String(trip.roomId)}
                  onClick={() => chooseTripForPendingTour(trip)}
                  className={`min-h-14 rounded-2xl border px-4 py-3 text-left transition-transform active:scale-95 ${t.cardBg} ${t.cardBorder}`}
                >
                  <span className={`block text-sm font-black ${t.mainText}`}>{String(trip.title || '未命名旅程')}</span>
                  <span className={`mt-1 block text-xs font-bold ${t.subText}`}>
                    {String(trip.startDate || '').replace(/-/g, '/')} - {String(trip.endDate || '').replace(/-/g, '/')}
                  </span>
                </button>
              ))}
            </div>
          </section>
        ) : null}

        {tourOpenError ? (
          <p className="mb-6 rounded-2xl border border-red-400/30 bg-red-500/10 px-4 py-3 text-sm font-bold text-red-500">
            {tourOpenError}
          </p>
        ) : null}

        {lobbyLoading ? (
          <section
            data-testid="lobby-skeleton"
            role="status"
            aria-label="正在同步旅程"
            className="grid grid-cols-1 gap-5 md:grid-cols-2 lg:grid-cols-3"
          >
            {[0, 1, 2].map((index) => (
              <div
                key={`lobby-skeleton-${index}`}
                aria-hidden="true"
                className={`h-56 motion-safe:animate-pulse rounded-3xl border ${t.cardBg} ${t.cardBorder}`}
              />
            ))}
            <span className="sr-only">正在同步你的 Google 帳號旅程…</span>
          </section>
        ) : visibleTripListError ? (
          <section data-testid="lobby-trip-list-error" className={`rounded-3xl border p-5 ${t.cardBg} ${t.cardBorder}`}>
            <p role="alert" className={`text-sm font-semibold leading-6 ${t.isLight ? 'text-red-800' : 'text-red-200'}`}>{visibleTripListError}</p>
            <Button variant="primary" className="mt-3" onClick={() => setTripListRefreshVersion((version) => version + 1)}>
              重新載入旅程清單
            </Button>
          </section>
        ) : !hasTrips ? (
          <div className="space-y-4 md:space-y-6">
            <EmptyState
              testId="lobby-empty-state"
              className={`${t.cardBg} ${t.cardBorder}`}
              icon={(
                <img className="h-28 w-full rounded-2xl object-cover" src={railwayPrint} alt="" />
              )}
              title={Object.keys(journal.memories).length ? '下一趟旅行，從這裡開始' : '建立你的第一個旅程'}
              description="已有邀請連結？點「加入旅程」。"
              primaryAction={{
                label: '建立新旅程',
                testId: 'lobby-empty-create-trip',
                onClick: openCreateModal,
              }}
              secondaryAction={{
                label: '加入旅程',
                testId: 'lobby-empty-import-trip',
                onClick: openImportModal,
              }}
            />
            {!exampleTripHidden ? (
              <DemoTripEntryCard
                trip={{ ...BUILT_IN_EXAMPLE_TRIP.meta, roomId: LOCAL_EXAMPLE_TRIP_ID }}
                onOpenDemo={openBuiltInDemo}
                onRemove={handleRemoveBuiltInDemo}
                onReset={handleResetBuiltInDemo}
              />
            ) : null}
            <FeatureIntroductionButton
              onOpen={openFeatureIntroduction}
              className="w-full"
            />
          </div>
        ) : (
          <section aria-labelledby="trip-list-heading">
            <h2 id="trip-list-heading" className={`mb-3 text-xl font-black tracking-tight ${t.mainText}`}>你的旅程</h2>
            <div className="grid grid-cols-1 items-start gap-3 md:grid-cols-2 lg:grid-cols-3">
            {visibleTrips.map((trip, index) => (
              <TripCard
                key={String(trip.roomId)}
                trip={trip}
                featured={index === 0}
                onArchive={canRecordTrip(trip) && !journal.loading && !journal.error && isOnline
                  ? () => recordTrip(trip)
                  : undefined}
                archiveLabel={trip.endDate && trip.endDate < lobbyTodayKey ? '完成並收進回憶' : '收進回憶'}
                onOpen={trip.accessStatus === 'active'
                  ? () => openTripRoom(trip.roomId)
                  : undefined}
                onEdit={trip.accessStatus === 'active'
                  ? (event) => openEditModal(event, trip)
                  : undefined}
                onDelete={trip.role === 'owner' && trip.accessStatus !== 'unavailable'
                  ? () => openTripDeletion(trip)
                  : undefined}
                onRetry={trip.accessStatus === 'unavailable'
                  ? () => setTripListRefreshVersion((version) => version + 1)
                  : undefined}
                onHide={trip.role === 'editor' ? () => {
                  const hiddenRoomId = String(trip.roomId);
                  const hideAccountUid = accountUid;
                  setHiddenTripIds((previous) => (
                    previous.includes(hiddenRoomId)
                      ? previous
                      : [...previous, hiddenRoomId]
                  ));
                  toast.info({
                    title: '已從這台裝置隱藏',
                    description: '雲端旅程與你的共同編輯權限不受影響。',
                    action: {
                      label: '復原',
                      onClick: () => {
                        if (currentAccountUidRef.current !== hideAccountUid) return;
                        setHiddenTripIds((previous) => (
                          previous.filter((roomId) => String(roomId) !== hiddenRoomId)
                        ));
                      },
                    },
                  });
                } : undefined}
                offlineSummary={offlineCacheSummaries.find(
                  (summary) => summary.roomId === trip.roomId,
                )}
              />
            ))}
            {!exampleTripHidden ? (
              <DemoTripEntryCard
                trip={{ ...BUILT_IN_EXAMPLE_TRIP.meta, roomId: LOCAL_EXAMPLE_TRIP_ID }}
                onOpenDemo={openBuiltInDemo}
                onRemove={handleRemoveBuiltInDemo}
                onReset={handleResetBuiltInDemo}
              />
            ) : null}
            </div>
          </section>
        )}
        </> : null}
      </div>

      <DeleteTripDialog
        open={Boolean(visibleTripPendingDeletion)}
        tripTitle={String(visibleTripPendingDeletion?.title || '')}
        isOnline={isOnline}
        busy={isDeletingTrip}
        error={deleteTripError}
        onClose={closeTripDeletion}
        onConfirm={handleDeleteTrip}
        t={t}
      />

      {!showFirstRunWelcome && visibleImportModal && (
        <div style={{ zIndex: 9999, touchAction: 'none' }} className="fixed inset-0 bg-slate-950/50 backdrop-blur-sm flex items-end sm:items-center justify-center sm:p-4 overflow-hidden w-full max-w-[100vw]" onClick={() => { setShowImportModal(false); setImportModalAccountUid(''); }}>
          <div style={{ touchAction: 'auto' }} className={`travel-panel border rounded-t-3xl sm:rounded-3xl p-5 pb-[max(1.25rem,env(safe-area-inset-bottom))] w-full max-w-md shadow-xl overflow-y-auto max-h-[92dvh] ${t.modalBg} ${t.cardBorder}`} onClick={e => e.stopPropagation()}>
            <h2 className={`mb-2 flex items-center gap-2 text-xl font-black ${t.mainText}`}><Icon name="download" />加入朋友的旅程</h2>
            <p className={`mb-4 text-sm font-semibold leading-6 ${t.subText}`}>貼上旅程擁有者提供的安全邀請連結。房間 ID 本身不會授予權限。</p>
            <input aria-label="旅程邀請連結" value={String(importInput)} onChange={e => setImportInput(e.target.value)} onKeyDown={e => { if (e.key === "Enter" && !isImporting) void handleImportTrip(); }} placeholder="貼上含有 invite 的邀請連結…" className={`mb-6 min-h-12 w-full rounded-xl border p-3 text-base md:text-sm ${t.inputBg} ${t.cardBorder} ${t.mainText}`} />
            <div className="flex justify-end gap-3"><Button onClick={() => { setShowImportModal(false); setImportModalAccountUid(''); }} variant="ghost" className={t.subText}>取消</Button><Button onClick={() => void handleImportTrip()} loading={isImporting} variant="primary">{isImporting ? "驗證中…" : "驗證並加入"}</Button></div>
          </div>
        </div>
      )}

      {!showFirstRunWelcome && visibleTripModalMode && (
        <APIProvider apiKey={API_KEY}>
          <div data-testid="trip-modal" style={{ zIndex: 9999, touchAction: 'none' }} className="fixed inset-0 bg-slate-950/50 backdrop-blur-sm flex items-end sm:items-center justify-center sm:p-4 overflow-hidden w-full max-w-[100vw]" onClick={() => { setTripModalMode(null); setTripModalAccountUid(''); }}>
            <div style={{ touchAction: 'auto' }} className={`travel-panel border rounded-t-3xl sm:rounded-3xl p-4 pb-[max(1rem,env(safe-area-inset-bottom))] md:p-6 w-full max-w-md shadow-xl overflow-y-auto overflow-x-hidden max-h-[92dvh] ${t.modalBg} ${t.cardBorder}`} onClick={e => e.stopPropagation()}>
              <h2 data-testid="trip-modal-title" className={`mb-6 flex items-center gap-3 text-2xl font-black ${t.mainText}`}><Icon name={visibleTripModalMode === 'create' ? 'plane' : 'edit'} size={24} />{visibleTripModalMode === 'create' ? '建立新旅程' : '編輯旅程設定'}</h2>
              <div className="space-y-5">
                <div>
                  <label className={`block text-xs font-bold mb-1.5 uppercase ${t.subText}`}>旅程專屬顏色</label>
                  <div className={`flex items-center gap-3 p-2 rounded-xl border ${t.inputBg} ${t.cardBorder}`}>
                    <div className="relative w-8 h-8 rounded-full overflow-hidden border-2 border-white"><input type="color" value={String(newThemeColor)} onChange={e => setNewThemeColor(e.target.value)} className="absolute -top-2 -left-2 w-12 h-12 cursor-pointer border-0 p-0" /></div>
                    <span className={`text-sm font-bold ${t.mainText}`}>{String(newThemeColor).toUpperCase()}</span>
                  </div>
                </div>
                <div><label className={`block text-xs font-bold mb-1.5 uppercase ${t.subText}`}>旅程名稱 *</label><input data-testid="trip-name-input" value={String(newTitle)} onChange={e => setNewTitle(e.target.value)} placeholder="ex: 瘋狂沖繩遊" className={`w-full p-3 rounded-xl border text-base md:text-sm ${t.inputBg} ${t.cardBorder} ${t.mainText}`} /></div>

                <div data-testid="trip-destination-field" className="z-50 relative">
                  <label className={`block text-xs font-bold mb-1.5 uppercase ${t.subText}`}>主要地點 (自動獲取天氣) *</label>
                  <DestinationSearch value={newDest} onChange={(val, coords) => { setNewDest(val); setNewDestCoords(isValidCoordinates(coords) ? coords : null); }} t={t} />
                </div>

                <div><label className={`block text-xs font-bold mb-1.5 uppercase ${t.subText}`}>旅行日期 *</label><button type="button" data-testid="trip-date-picker-button" onClick={() => setShowDatePicker(true)} className={`w-full p-3 rounded-xl border flex justify-between items-center cursor-pointer ${t.inputBg} ${t.cardBorder} ${t.mainText}`}><span data-testid="trip-date-range">{newStart && newEnd ? `${String(newStart)} 至 ${String(newEnd)}` : '點擊選擇出發與回程日期'}</span><Icon name="calendar" size={18} /></button></div>
                {IS_FIREBASE_EMULATOR && visibleTripModalMode === "create" ? (
                  <button
                    type="button"
                    data-testid="fill-emulator-required-fields"
                    onClick={fillEmulatorRequiredFields}
                    className="w-full rounded-xl border border-amber-400/40 bg-amber-400/10 px-4 py-3 text-left text-xs font-bold text-amber-500 transition-colors hover:bg-amber-400/20"
                  >
                    🧪 自動填入 Emulator 測試地點與日期
                  </button>
                ) : null}

                <div>
                  <label className={`block text-xs font-bold mb-2 uppercase ${t.subText}`}>同行成員 (記帳用)</label>
                  <div className={`flex flex-wrap gap-2 items-center p-3 rounded-xl border min-h-14 ${t.inputBg} ${t.cardBorder}`}>
                    {(newMembers || []).map((m, idx) => (
                      <span key={`mem-${idx}`} className="bg-[var(--travel-wash)] text-[var(--travel-link)] pl-3 rounded-lg text-sm font-bold flex items-center gap-2 border border-blue-500/20 shadow-sm">
                        {String(m)}
                        <button onClick={() => setNewMembers((members) => normalizeMembers(members.filter((name) => name !== m)))} className="size-11 hover:text-red-500 transition-colors" aria-label={`移除 ${String(m)}`}>✕</button>
                      </span>
                    ))}
                    {showAddMember ? (
                      <div className={`flex w-full min-w-0 items-center gap-1 p-1 rounded-xl border border-blue-500 ${t.cardMetaBg}`}>
                        <input autoFocus value={String(tempMember)} onChange={e => setTempMember(e.target.value)} onKeyDown={e => { if (e.key === 'Enter' && String(tempMember).trim()) { if (!newMembers.includes(String(tempMember).trim())) setNewMembers([...newMembers, String(tempMember).trim()]); setTempMember(""); setShowAddMember(false); } }} placeholder="名稱..." className={`bg-transparent text-base md:text-sm outline-none min-w-0 flex-1 px-2 ${t.mainText}`} />
                        <button onClick={() => { if (String(tempMember).trim() && !newMembers.includes(String(tempMember).trim())) setNewMembers([...newMembers, String(tempMember).trim()]); setTempMember(""); setShowAddMember(false); }} aria-label="確認新增成員" className="grid size-11 place-items-center rounded-xl bg-blue-600 text-white"><Icon name="checkCircle" /></button>
                        <button onClick={() => setShowAddMember(false)} aria-label="取消新增成員" className={`grid size-11 place-items-center rounded-xl ${t.subText}`}><Icon name="close" /></button>
                      </div>
                    ) : (
                      <button onClick={() => setShowAddMember(true)} className={`inline-flex min-h-11 items-center gap-1.5 px-3 rounded-xl text-sm font-bold border border-dashed ${t.subText} ${t.cardBorder}`}><Icon name="plus" size={16} />新增</button>
                    )}
                  </div>
                </div>
                <div>
                  <label className={`block text-xs font-bold mb-1.5 uppercase ${t.subText}`}>主要交通</label>
                  <select value={String(newTransport)} onChange={e => setNewTransport(e.target.value)} className={`w-full p-3.5 rounded-xl outline-none focus:ring-2 focus:ring-blue-500 transition-colors border text-base md:text-sm ${t.inputBg} ${t.cardBorder} ${t.mainText}`}>
                    <option value="汽車 🚗">汽車 🚗</option><option value="火車/高鐵 🚅">火車/高鐵 🚅</option><option value="飛機 ✈️">飛機 ✈️</option><option value="機車 🛵">機車 🛵</option><option value="大眾運輸 🚌">大眾運輸 🚌</option>
                  </select>
                </div>
              </div>
              <div className={`flex justify-end gap-3 mt-8 pt-5 border-t ${t.cardBorder}`}><button onClick={() => { setTripModalMode(null); setTripModalAccountUid(''); }} className={`px-5 py-2.5 text-sm font-bold ${t.mainText}`}>取消</button><button type="button" data-testid="create-trip-submit" onClick={() => void handleSaveTripModal()} disabled={isSavingTrip} className="min-h-11 rounded-xl bg-blue-600 px-6 text-sm font-bold text-white hover:bg-blue-700 disabled:cursor-not-allowed disabled:opacity-50">{isSavingTrip ? "儲存中..." : (visibleTripModalMode === 'create' ? '確認建立' : '儲存變更')}</button></div>
            </div>
          </div>
        </APIProvider>
      )}

      {showDatePicker && visibleTripModalMode && ( <DateRangePickerModal initialStart={newStart} initialEnd={newEnd} onClose={() => setShowDatePicker(false)} onConfirm={(start, end) => { setNewStart(start); setNewEnd(end); setShowDatePicker(false); }} t={t} /> )}

      {visibleOfflinePreviewData && (
        <OfflineTripPreview accountUid={accountUid}
           summary={visibleOfflinePreviewData}
           isOnline={isOnline}
           onBack={() => {
             setOfflinePreviewData(null);
             setOfflinePreviewAccountUid('');
           }}
           onClearCache={async () => {
             const ok = await confirm({
               title: "清除此裝置的離線資料？",
               description: "只會刪除這台裝置的快取，不會刪除雲端旅程。",
               confirmText: "清除",
               cancelText: "取消"
             });
             if (ok) {
               const res = await removeOfflineTripSnapshot(visibleOfflinePreviewData.roomId, accountUid, { waitForFiles: true });
               if (res && res.ok) {
                 refreshOfflineCacheSummaries();
                 setOfflinePreviewData(null);
                 setOfflinePreviewAccountUid('');
                 toast.info({ title: "已清除離線資料" });
               } else {
                 toast.info({
                   title: "清除離線快取失敗",
                   description: "儲存空間發生錯誤或已滿。"
                 });
               }
             }
           }}
           onOpenOnline={() => {
             if (isOnline) {
               const id = visibleOfflinePreviewData.roomId;
               setOfflinePreviewData(null);
               setOfflinePreviewAccountUid('');
               openTripRoom(id);
             }
           }}
        />
      )}
    </div>
    <OfflineBanner isOnline={isOnline} mode="lobby" aboveNavigation />
    {showAppearanceDialog ? (
      <AppearanceDialog
        color={customBgColor}
        onColorChange={setCustomBgColor}
        onClose={closeLobbyAppearance}
        t={t}
      />
    ) : null}
    <SignInDialog
      open={showSignInDialog}
      reason={signInReason}
      busy={authSession.busy}
      error={authSession.error}
      onSignIn={authSession.signInWithGoogle}
      onClose={closeSignInDialog}
      t={t}
    />
    {showFirstRunWelcome ? (
      <FirstRunWelcomeDialog
        t={t}
        onOpenDemo={() => completeFirstRunOnboarding('demo')}
        onCreateTrip={() => completeFirstRunOnboarding('create')}
        onSkip={() => completeFirstRunOnboarding('skip')}
      />
    ) : null}
    {showFeatureIntroduction ? (
      <FirstRunWelcomeDialog
        mode="replay"
        t={t}
        onOpenDemo={() => openBuiltInDemo('overview')}
        onCreateTrip={() => {
          closeFeatureIntroduction();
          openCreateModal();
        }}
        onClose={closeFeatureIntroduction}
      />
    ) : null}
    {releaseExperience}
    </>
  );
}
