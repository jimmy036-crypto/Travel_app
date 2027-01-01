// TripDetail.jsx
import React, { useState, useEffect, useRef, useCallback, useMemo } from 'react';
import { createPortal, flushSync } from 'react-dom';
import { useMapsLibrary, useMap, AdvancedMarker, Pin, Map } from '@vis.gl/react-google-maps';
import { DragDropContext, Droppable, Draggable } from '@hello-pangea/dnd';
import html2canvas from 'html2canvas-pro';

import {
  MemoViewModal,
  PlaceDetailsModal,
  EditItemModal,
  CopyItemModal,
  ExpenseModal,
  FullscreenTicketModal,
  ChecklistModal,
  ExportItineraryModal,
  Directions
} from './components/UIComponents.jsx';
import { SyncStatusIndicator } from './components/SyncStatusIndicator.jsx';
import { AppSettingsMenu } from './components/AppSettingsMenu.jsx';
import { AppearanceDialog } from './components/AppearanceDialog.jsx';
import { CURRENT_RELEASE_NOTES } from './config/releaseNotes.js';
import { EmptyState } from './components/ui/EmptyState.jsx';
import { Icon } from './components/ui/Icon.jsx';
import { SkeletonButton, SkeletonText } from './components/ui/Skeleton.jsx';

import {
  formatStayTime,
  generateId,
  getDayDisplay,
  getRouteKey,
  getTransitTimelinePresentation,
  getExploreIcon,
  getThemeClasses,
  isValidCoordinates,
  normalizeMembers,
  openExternalUrl,
  parseDateOnlyLocal,
  sortDayIds,
} from "./helpers";
import { CATEGORIES, MAP_ID } from "./constants";
import {
  calculateExpenseStats,
} from "./features/expenses/expenseCalculations";
import { PRE_TRIP_ID } from './features/expenses/expenseConstants.js';
import { getSuggestedExpenseCurrency, resolveExpenseDefaultDay } from './features/expenses/expenseDefaults.js';
import { buildSettlementBalanceModel } from './features/expenses/settlementBalanceModel.js';
import {
  moveItineraryItem,
  previewArrivalTimes,
  sameSchedule,
} from "./features/itinerary/itineraryCalculations";
import { useConfirm } from './components/ui/useConfirm.js';
import { useToast } from './components/ui/useToast.js';
import { PendingMarkers, PendingPlacesButton, PlacePlannerSheet, PlanningSearch } from './features/places/PlacePlanner.jsx';
import { useItineraryChanges } from './features/itinerary/useItineraryChanges.js';
import { normalizeItinerary } from './features/places/planningGuard.js';
import { usePlacePlanner } from './features/places/usePlacePlanner.js';
import { usePlaceActions } from './features/places/usePlaceActions.js';
import { useExpenseActions } from './features/expenses/useExpenseActions.js';
import { ExpenseSection } from './features/expenses/ExpenseSection.jsx';
import {
  cancelSettlementTransferPaid,
  markSettlementTransferPaid,
  settlementTransferKey,
} from './features/expenses/settlementTransferRecords.js';
import { TicketEditorModal } from './features/tickets/TicketEditorModal.jsx';
import { TicketWalletSection } from './features/tickets/TicketWalletSection.jsx';
import { copyTicketOrderNumber } from './features/tickets/ticketClipboard.js';
import { useCompanionIdentity } from './features/companion/useCompanionIdentity.js';
import { CompanionPicker } from './features/companion/CompanionIdentity.jsx';
import { useTicketActions } from './features/tickets/useTicketActions.js';
import { createDefaultFirebaseTripRepository } from './features/trip-data/defaultFirebaseTripRepository.js';
import { normalizeTripCapabilities } from './features/trip-data/tripCapabilities.js';
import {
  CLOUD_FEATURE_UNAVAILABLE_MESSAGE,
  LOCAL_EXAMPLE_TRIP_ID,
} from './features/trip-data/exampleTripConstants.js';
import { useMobileViewport } from './hooks/useMobileViewport.js';
import { MobileDaySwitcher } from './features/itinerary/MobileDaySwitcher.jsx';
import { ArrivalTimeDialog, ScheduleButton } from './features/itinerary/ArrivalTimeDialog.jsx';
import { DayPace } from './features/itinerary/DayPace.jsx';
import { useJourney } from './features/journey/useJourney.js';
import { TravelDay } from './features/journey/TravelDay.jsx';
import { JourneyReview } from './features/journey/JourneyReview.jsx';
import { navigationUrl, stopName } from './features/journey/journeyModel.js';
import './features/journey/journey.css';
import { RouteSegmentDialog } from './features/itinerary/RouteSegmentDialog.jsx';
import { segmentIssue, summarizeDay } from './features/itinerary/dayPace.js';
import { DesktopDayNavigator } from './features/itinerary/DesktopDayNavigator.jsx';
import TripCover from './components/ui/TripCover.jsx';
import { useTravelThemeTone } from './hooks/useTravelThemeTone.js';
import { TransitLeg } from './features/itinerary/TransitTimelineRow.jsx';
import { MobileTripHeader } from './features/itinerary/MobileTripHeader.jsx';
import { MobileMapTopBar } from './features/map/MobileMapTopBar.jsx';
import { MobileCompactUtilityBar } from './components/MobileCompactUtilityBar.jsx';
import { TripTabBar } from './features/navigation/TripTabBar.jsx';
import {
  MobileItineraryTimeline,
  MobileTimelineSkeleton,
} from './features/itinerary/MobileItineraryTimeline.jsx';
import { MobileTripMapView } from './features/map/MobileTripMapView.jsx';
import { MapExploreControls } from './features/map/MapExploreControls.jsx';
import { MapExploreResultSheet } from './features/map/MapExploreResultSheet.jsx';
import { MapExploreSelectionSheet } from './features/map/MapExploreSelectionSheet.jsx';
import { createExploreSearchRequest, resolveExploreOrigin } from './features/map/mapExploreModel.js';
import { ParkingLayerController } from './features/parking/ParkingLayerController.jsx';
import { isDrivingContext } from './features/parking/parkingDrivingContext.js';
import {
  sanitizeParkingPlan,
  updatePlaceParkingPlan,
} from './features/parking/parkingPersistencePolicy.js';
import {
  computeDrivingRouteOptimization,
  getRouteLegMinutes,
  getRouteTotals,
} from './features/map/googleRoutes.js';
import { isDndDebugEnabled, traceDnd, traceDndNextFrame } from './features/itinerary/dndDebugTrace.js';
import { DndDebugPanel } from './features/itinerary/DndDebugPanel.jsx';
import { buildPrintPreviewToolbar } from './features/export/itineraryPrintPreview.js';
import { AccountSection } from './features/auth/AccountSection.jsx';

const IS_FIREBASE_EMULATOR =
  import.meta.env.MODE === "emulator"
  || import.meta.env.VITE_USE_FIREBASE_EMULATOR === "true";




const PLACE_RESOURCE_META = Object.freeze({
  menu: { icon: '🍽️', label: '菜單' },
  reservation: { icon: '📅', label: '訂位' },
  article: { icon: '📝', label: '推薦文章' },
  official: { icon: '🌐', label: '官網' },
  social: { icon: '📱', label: '社群' },
  other: { icon: '🔗', label: '連結' },
});

const isImagePlaceResource = (resource) => (
  String(resource?.contentType || '').toLowerCase().startsWith('image/')
  || String(resource?.kind || '') === 'image'
);

const isPdfPlaceResource = (resource) => (
  String(resource?.contentType || '').toLowerCase() === 'application/pdf'
  || String(resource?.fileName || '').toLowerCase().endsWith('.pdf')
  || String(resource?.kind || '') === 'pdf'
);

const hydrateProtectedPlaceImages = async (itinerary, repository) => {
  const entries = await Promise.all(Object.entries(itinerary || {}).map(async ([dayId, items]) => {
    const hydratedItems = await Promise.all((Array.isArray(items) ? items : []).map(async (item) => {
      const hydrateImage = async (attachment, assumeImage = false) => {
        if (!attachment?.storagePath || (!assumeImage && !isImagePlaceResource(attachment))) {
          return attachment;
        }
        try {
          const url = await repository.readAttachment(attachment);
          return url ? { ...attachment, url } : attachment;
        } catch (error) {
          console.warn('Protected place image could not be loaded.', error);
          return attachment;
        }
      };
      return {
        ...item,
        placePhoto: await hydrateImage(item?.placePhoto, true),
        resources: await Promise.all(
          (Array.isArray(item?.resources) ? item.resources : []).map(
            (resource) => hydrateImage(resource),
          ),
        ),
      };
    }));
    return [dayId, hydratedItems];
  }));
  return Object.fromEntries(entries);
};

const getPlaceResourceMeta = (resourceOrType) => {
  const resource = typeof resourceOrType === 'object' && resourceOrType !== null
    ? resourceOrType
    : { type: resourceOrType };
  const base = PLACE_RESOURCE_META[resource.type] || PLACE_RESOURCE_META.other;
  if (isImagePlaceResource(resource)) return { ...base, icon: '🖼️', label: `${base.label}圖片` };
  if (isPdfPlaceResource(resource)) return { ...base, icon: '📄', label: `${base.label} PDF` };
  return base;
};

const getPlaceNavigationUrl = (item) => navigationUrl(item) || 'https://www.google.com/maps';

const getPlaceMapUrl = (item) => {
  const customUrl = String(item?.navigationUrl || '').trim();
  if (/^https?:\/\//i.test(customUrl)) return customUrl;

  const lat = Number(item?.lat);
  const lng = Number(item?.lng);
  if (Number.isFinite(lat) && Number.isFinite(lng)) {
    return `https://www.google.com/maps/search/?api=1&query=${encodeURIComponent(`${lat},${lng}`)}`;
  }

  const query = String(item?.address || item?.customName || item?.name || '').trim();
  return query
    ? `https://www.google.com/maps/search/?api=1&query=${encodeURIComponent(query)}`
    : 'https://www.google.com/maps';
};


function DayThemeButton({ dayId, theme, onEdit, mobile, t }) {
  return (
    <h2 className="min-w-0">
      <button
        type="button"
        aria-label={theme ? `編輯 ${dayId} 的主題：${theme}` : `新增 ${dayId} 的主題`}
        onClick={() => onEdit(dayId)}
        className={`flex max-w-full items-center gap-1.5 rounded-lg text-left ${mobile ? 'min-h-11' : 'min-h-7'} ${t.mainText}`}
      >
        <span className="min-w-0">
          {mobile && <span data-testid="mobile-day-theme-label" className={`block text-xs font-bold ${t.subText}`}>本日主題</span>}
          <span
            data-testid={mobile ? 'mobile-day-theme-name' : 'day-theme-name'}
            className={`line-clamp-2 font-bold leading-6 [overflow-wrap:anywhere] ${theme ? 'text-lg' : `export-hide text-sm ${t.subText}`}`}
          >
            {theme || '新增主題'}
          </span>
        </span>
        <Icon name={theme ? 'edit' : 'plus'} size={16} className="export-hide shrink-0 text-(--travel-link)" />
      </button>
    </h2>
  );
}

const PlacePhotoLightbox = ({ photo, onClose }) => {
  const photoUrl = String(photo?.url || '');
  const [failedImageUrl, setFailedImageUrl] = useState('');
  const imageError = Boolean(photoUrl) && failedImageUrl === photoUrl;
  useEffect(() => {
    if (!photo) return undefined;

    const previousOverflow = document.body.style.overflow;
    const handleKeyDown = (event) => {
      if (event.key === 'Escape') onClose();
    };

    document.body.style.overflow = 'hidden';
    window.addEventListener('keydown', handleKeyDown);

    return () => {
      document.body.style.overflow = previousOverflow;
      window.removeEventListener('keydown', handleKeyDown);
    };
  }, [photo, onClose]);

  if (!photoUrl) return null;

  return (
    <div
      className="fixed inset-0 z-10040 flex items-center justify-center bg-slate-950/95 p-0 sm:p-6 backdrop-blur-sm"
      role="dialog"
      aria-modal="true"
      aria-label={`${String(photo.title || '景點照片')}預覽`}
      onClick={onClose}
    >
      <div
        className="relative flex h-full w-full max-w-6xl flex-col overflow-hidden bg-black sm:h-auto sm:max-h-[92dvh] sm:rounded-3xl sm:border sm:border-white/15 sm:shadow-2xl"
        onClick={(event) => event.stopPropagation()}
      >
        <div className="flex min-h-16 items-center gap-3 border-b border-white/10 bg-slate-950/90 px-4 pt-[max(0.75rem,env(safe-area-inset-top))] pb-3 text-white sm:px-5 sm:pt-3">
          <div className="min-w-0 flex-1">
            <p className="truncate text-sm font-black">{String(photo.title || '景點參考照片')}</p>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="flex h-11 w-11 shrink-0 items-center justify-center rounded-full border border-white/15 bg-white/10 text-xl font-bold text-white active:scale-95"
            aria-label="關閉照片"
          >
            ✕
          </button>
        </div>

        <div className="relative flex min-h-0 flex-1 items-center justify-center overflow-auto bg-black p-3 sm:p-5">
          {imageError ? (
            <div className="max-w-sm rounded-2xl border border-red-400/30 bg-red-500/10 p-6 text-center text-white">
              <div className="text-4xl">🖼️</div>
              <p className="mt-3 text-sm font-black">照片載入失敗</p>
              <p className="mt-1 text-xs text-slate-300">檔案可能已移除，或目前網路連線不穩定。</p>
            </div>
          ) : (
            <img
              src={photoUrl}
              alt={String(photo.title || '景點參考照片')}
              className="max-h-full max-w-full select-none object-contain"
              draggable={false}
              onError={() => setFailedImageUrl(photoUrl)}
            />
          )}
        </div>

        <div className="border-t border-white/10 bg-slate-950/90 px-4 pt-3 pb-[max(0.75rem,env(safe-area-inset-bottom))] text-center text-xs text-slate-400 sm:pb-3">
          點擊黑色背景或右上角即可關閉
        </div>
      </div>
    </div>
  );
};


const PlaceResourcesModal = ({ item, mode = 'menu', onClose, onOpenResource }) => {
  const allResources = Array.isArray(item?.resources)
    ? item.resources.filter((resource) => resource?.url || resource?.storagePath)
    : [];
  const resources = allResources.filter((resource) => (
    mode === 'menu' ? resource.type === 'menu' : resource.type !== 'menu'
  ));
  const imageResources = resources.filter(isImagePlaceResource);
  const externalResources = resources.filter((resource) => !isImagePlaceResource(resource));
  const [activeIndex, setActiveIndex] = useState(0);
  const [failedImageUrl, setFailedImageUrl] = useState('');
  const [zoomState, setZoomState] = useState({ url: '', value: 1 });
  const touchStartXRef = useRef(null);

  const safeActiveIndex = Math.min(activeIndex, Math.max(0, imageResources.length - 1));
  const currentImage = imageResources[safeActiveIndex] || null;
  const currentImageUrl = String(currentImage?.url || '');
  const imageError = Boolean(currentImageUrl) && failedImageUrl === currentImageUrl;
  const zoom = zoomState.url === currentImageUrl ? zoomState.value : 1;
  const title = mode === 'menu' ? '菜單' : '景點資料';

  const updateZoom = (updater) => {
    setZoomState((previous) => {
      const currentValue = previous.url === currentImageUrl ? previous.value : 1;
      const nextValue = typeof updater === 'function' ? updater(currentValue) : updater;
      return { url: currentImageUrl, value: Number(nextValue) || 1 };
    });
  };

  useEffect(() => {
    const previousOverflow = document.body.style.overflow;
    const handleKeyDown = (event) => {
      if (event.key === 'Escape') onClose();
      if (event.key === 'ArrowLeft' && imageResources.length > 1) {
        setActiveIndex((index) => (index - 1 + imageResources.length) % imageResources.length);
      }
      if (event.key === 'ArrowRight' && imageResources.length > 1) {
        setActiveIndex((index) => (index + 1) % imageResources.length);
      }
    };

    document.body.style.overflow = 'hidden';
    window.addEventListener('keydown', handleKeyDown);
    return () => {
      document.body.style.overflow = previousOverflow;
      window.removeEventListener('keydown', handleKeyDown);
    };
  }, [imageResources.length, onClose]);

  if (!item || resources.length === 0) return null;

  const goPrevious = () => {
    if (imageResources.length <= 1) return;
    setActiveIndex((index) => (index - 1 + imageResources.length) % imageResources.length);
  };

  const goNext = () => {
    if (imageResources.length <= 1) return;
    setActiveIndex((index) => (index + 1) % imageResources.length);
  };

  const handleTouchStart = (event) => {
    touchStartXRef.current = event.touches?.[0]?.clientX ?? null;
  };

  const handleTouchEnd = (event) => {
    const startX = touchStartXRef.current;
    const endX = event.changedTouches?.[0]?.clientX ?? null;
    touchStartXRef.current = null;
    if (startX === null || endX === null || zoom > 1) return;
    const delta = endX - startX;
    if (Math.abs(delta) < 50) return;
    if (delta > 0) goPrevious();
    else goNext();
  };

  return (
    <div
      className="fixed inset-0 z-10020 flex items-end justify-center bg-slate-950/90 backdrop-blur-sm md:items-center md:p-5"
      role="dialog"
      aria-modal="true"
      aria-label={`${title}檢視器`}
      onClick={onClose}
    >
      <div
        className="flex max-h-[96dvh] w-full max-w-3xl flex-col overflow-hidden rounded-t-3xl border border-white/10 bg-slate-950 text-white shadow-2xl md:max-h-[92dvh] md:rounded-3xl"
        onClick={(event) => event.stopPropagation()}
      >
        <div className="flex min-h-16 items-center gap-3 border-b border-white/10 px-4 pt-[max(0.75rem,env(safe-area-inset-top))] pb-3 md:px-5 md:pt-3">
          <div className="min-w-0 flex-1">
            <p className="truncate text-sm font-black">{title}・{String(item.customName || item.name || '景點')}</p>
            <p className="mt-0.5 text-xs text-slate-400">
              {imageResources.length > 0 ? `${imageResources.length} 張圖片` : ''}
              {imageResources.length > 0 && externalResources.length > 0 ? '・' : ''}
              {externalResources.length > 0 ? `${externalResources.length} 個連結／文件` : ''}
            </p>
          </div>
          <button type="button" onClick={onClose} className="flex h-11 w-11 shrink-0 items-center justify-center rounded-full border border-white/15 bg-white/10 text-xl font-bold" aria-label="關閉">
            ✕
          </button>
        </div>

        <div className="min-h-0 flex-1 overflow-y-auto overscroll-contain">
          {currentImage ? (
            <div className="border-b border-white/10 bg-black">
              <div
                className="relative flex min-h-[46dvh] items-center justify-center overflow-auto p-3 md:min-h-[54dvh] md:p-5"
                onTouchStart={handleTouchStart}
                onTouchEnd={handleTouchEnd}
              >
                {imageError ? (
                  <div className="rounded-2xl border border-red-400/30 bg-red-500/10 p-6 text-center">
                    <div className="text-4xl">🖼️</div>
                    <p className="mt-3 text-sm font-black">圖片載入失敗</p>
                    <p className="mt-1 text-xs text-slate-300">請檢查網路，或重新上傳這張圖片。</p>
                  </div>
                ) : (
                  <img
                    src={currentImage.url}
                    alt={String(currentImage.title || title)}
                    className="max-h-[62dvh] max-w-full select-none object-contain transition-transform duration-150"
                    style={{ transform: `scale(${zoom})`, transformOrigin: 'center center' }}
                    draggable={false}
                    onDoubleClick={() => updateZoom((value) => value > 1 ? 1 : 2)}
                    onError={() => setFailedImageUrl(currentImageUrl)}
                  />
                )}

                {imageResources.length > 1 ? (
                  <>
                    <button type="button" onClick={goPrevious} className="absolute left-2 flex h-11 w-11 items-center justify-center rounded-full border border-white/15 bg-black/55 text-xl md:left-4" aria-label="上一張">‹</button>
                    <button type="button" onClick={goNext} className="absolute right-2 flex h-11 w-11 items-center justify-center rounded-full border border-white/15 bg-black/55 text-xl md:right-4" aria-label="下一張">›</button>
                  </>
                ) : null}

                <div className="absolute bottom-3 right-3 flex items-center overflow-hidden rounded-xl border border-white/15 bg-black/65 shadow-lg">
                  <button type="button" onClick={() => updateZoom((value) => Math.max(1, Number((value - 0.5).toFixed(1))))} disabled={zoom <= 1} className="flex h-10 w-10 items-center justify-center text-lg font-bold disabled:opacity-35" aria-label="縮小">−</button>
                  <button type="button" onClick={() => updateZoom(1)} className="h-10 min-w-14 border-x border-white/10 px-2 text-xs font-bold">{Math.round(zoom * 100)}%</button>
                  <button type="button" onClick={() => updateZoom((value) => Math.min(3, Number((value + 0.5).toFixed(1))))} disabled={zoom >= 3} className="flex h-10 w-10 items-center justify-center text-lg font-bold disabled:opacity-35" aria-label="放大">＋</button>
                </div>
              </div>

              <div className="border-t border-white/10 px-4 py-3">
                <div className="flex items-center justify-between gap-3">
                  <p className="min-w-0 flex-1 truncate text-xs font-bold">{String(currentImage.title || `${title}圖片`)}</p>
                  <span className="shrink-0 rounded-full bg-white/10 px-2.5 py-1 text-xs font-bold text-slate-300">{safeActiveIndex + 1}/{imageResources.length}</span>
                </div>
                {imageResources.length > 1 ? (
                  <div className="mt-3 flex gap-2 overflow-x-auto pb-1 scrollbar-hide">
                    {imageResources.map((resource, index) => (
                      <button
                        key={String(resource.id || resource.url)}
                        type="button"
                        onClick={() => setActiveIndex(index)}
                        className={`h-14 w-20 shrink-0 overflow-hidden rounded-xl border-2 ${index === safeActiveIndex ? 'border-blue-400' : 'border-transparent opacity-60'}`}
                        aria-label={`查看第 ${index + 1} 張`}
                      >
                        <img src={resource.url} alt="" className="h-full w-full object-cover" />
                      </button>
                    ))}
                  </div>
                ) : null}
              </div>
            </div>
          ) : null}

          {externalResources.length > 0 ? (
            <div className="space-y-2 p-4 md:p-5">
              <p className="text-xs font-bold uppercase tracking-wider text-slate-400">
                {mode === 'menu' ? '其他菜單來源' : '可開啟資料'}
              </p>
              {externalResources.map((resource) => {
                const meta = getPlaceResourceMeta(resource);
                return (
                  <button
                    key={String(resource.id || resource.url)}
                    type="button"
                    onClick={() => onOpenResource?.(resource)}
                    className="flex min-h-14 w-full items-center gap-3 rounded-2xl border border-white/10 bg-white/5 px-4 text-left active:scale-[0.99]"
                  >
                    <span className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-white/10 text-xl">{meta.icon}</span>
                    <span className="min-w-0 flex-1">
                      <span className="block truncate text-sm font-bold">{String(resource.title || meta.label)}</span>
                      <span className="mt-0.5 block truncate text-xs text-slate-400">點擊後開啟{isPdfPlaceResource(resource) ? ' PDF' : '網頁'}</span>
                    </span>
                    <span className="text-slate-400">↗</span>
                  </button>
                );
              })}
            </div>
          ) : null}
        </div>

        <div className="border-t border-white/10 px-4 pt-3 pb-[max(0.75rem,env(safe-area-inset-bottom))] text-center text-xs text-slate-400 md:pb-3">
          圖片可左右滑動並放大；PDF、訂位與文章會使用外部瀏覽器開啟
        </div>
      </div>
    </div>
  );
};

const PlaceItemDetailModal = ({
  item,
  googlePlace,
  googleError,
  isFetchingGoogle,
  onLoadGoogle,
  onClose,
  onEdit,
  onNavigate,
  onSearchNearby,
  onCopy,
  onDelete,
  onViewMenu,
  onViewPhoto,
  onOpenResource,
  t,
}) => {
  const [showGoogleSection, setShowGoogleSection] = useState(false);
  const [copiedLocation, setCopiedLocation] = useState(false);

  useEffect(() => {
    const previousOverflow = document.body.style.overflow;
    const handleKeyDown = (event) => {
      if (event.key === 'Escape') onClose();
    };

    document.body.style.overflow = 'hidden';
    window.addEventListener('keydown', handleKeyDown);
    return () => {
      document.body.style.overflow = previousOverflow;
      window.removeEventListener('keydown', handleKeyDown);
    };
  }, [onClose]);

  if (!item) return null;

  const displayName = String(item.customName || item.name || '景點');
  const originalName = item.customName && item.name && item.customName !== item.name
    ? String(item.name)
    : '';
  const allResources = Array.isArray(item.resources)
    ? item.resources.filter((resource) => resource?.url || resource?.storagePath)
    : [];
  const menuResources = allResources.filter((resource) => resource.type === 'menu');
  const nonMenuResources = allResources.filter((resource) => resource.type !== 'menu');
  const practicalResources = nonMenuResources.filter((resource) => (
    ['reservation', 'official', 'social'].includes(String(resource.type || ''))
    && !isImagePlaceResource(resource)
  ));
  const referenceImages = nonMenuResources.filter(isImagePlaceResource);
  const referenceResources = nonMenuResources.filter((resource) => (
    !isImagePlaceResource(resource)
    && !practicalResources.some((entry) => String(entry.id) === String(resource.id))
  ));
  const googlePhotos = Array.isArray(googlePlace?.photos) ? googlePlace.photos.slice(0, 4) : [];
  const googleReviews = Array.isArray(googlePlace?.reviews) ? googlePlace.reviews.slice(0, 3) : [];
  const address = String(item.address || googlePlace?.formatted_address || '').trim();
  const coordinates = isValidCoordinates(item.lat, item.lng)
    ? `${Number(item.lat).toFixed(6)}, ${Number(item.lng).toFixed(6)}`
    : '';
  const locationText = address || coordinates;
  const hasCustomNavigation = /^https?:\/\//i.test(String(item.navigationUrl || '').trim());

  const handleCopyLocation = async () => {
    if (!locationText) return;
    try {
      if (navigator.clipboard?.writeText) {
        await navigator.clipboard.writeText(locationText);
      } else {
        window.prompt('請複製定位資訊', locationText);
      }
      setCopiedLocation(true);
      window.setTimeout(() => setCopiedLocation(false), 1600);
    } catch {
      window.prompt('請複製定位資訊', locationText);
    }
  };

  const handleToggleGoogle = () => {
    const nextOpen = !showGoogleSection;
    setShowGoogleSection(nextOpen);
    if (nextOpen && !googlePlace && !isFetchingGoogle) onLoadGoogle?.(item);
  };

  return (
    <div
      data-testid="place-detail-sheet"
      className="fixed inset-0 z-10010 flex items-end justify-center bg-slate-950/80 backdrop-blur-sm md:items-center md:p-5"
      role="dialog"
      aria-modal="true"
      aria-label={`${displayName}詳細資訊`}
      onClick={onClose}
    >
      <div
        className={`flex max-h-[96dvh] w-full max-w-2xl flex-col overflow-hidden rounded-t-3xl border shadow-2xl md:max-h-[92dvh] md:rounded-3xl ${t.modalBg} ${t.cardBorder}`}
        onClick={(event) => event.stopPropagation()}
      >
        <div className={`flex min-h-16 items-center gap-3 border-b px-4 pt-[max(0.75rem,env(safe-area-inset-top))] pb-3 backdrop-blur-xl md:px-5 md:pt-3 ${t.cardBg} ${t.cardBorder}`}>
          <div className="min-w-0 flex-1">
            <h2 data-testid="place-detail-title" className={`truncate text-base font-black ${t.mainText}`}>{displayName}</h2>
            <div className={`mt-1 flex flex-wrap items-center gap-x-2 gap-y-1 text-xs font-bold ${t.subText}`}>
              {item.time ? <span className="inline-flex items-center gap-1 tabular-nums"><Icon name="clock" size={15} />{String(item.time)}</span> : null}
              {item.stayTime !== undefined ? <span>・{formatStayTime(item.stayTime)}</span> : null}
              {originalName ? <span className="truncate opacity-70">・{originalName}</span> : null}
            </div>
          </div>
          <button
            type="button"
            onClick={onClose}
            className={`flex h-11 w-11 shrink-0 items-center justify-center rounded-full border text-xl font-bold active:scale-95 ${t.cardBg} ${t.cardBorder} ${t.mainText}`}
            aria-label="關閉景點詳細資訊"
          >
            ✕
          </button>
        </div>

        <div className="min-h-0 flex-1 overflow-y-auto overscroll-contain scrollbar-hide">
          <section data-testid="place-detail-quick-actions" className="grid grid-cols-2 gap-2 px-4 pt-3 sm:grid-cols-4 md:px-5">
            <button
              type="button"
              data-testid="place-detail-navigate-button"
              onClick={() => onNavigate?.(item)}
              className="flex min-h-11 items-center justify-center gap-1.5 rounded-xl bg-(--travel-wash) px-3 text-sm font-bold text-(--travel-link) active:scale-95"
            >
              <Icon name="location" size={18} /> 導航
            </button>
            <button
              type="button"
              data-testid="place-detail-nearby-button"
              onClick={() => onSearchNearby?.(item)}
              className={`flex min-h-11 items-center justify-center gap-1.5 rounded-xl border px-3 text-sm font-bold active:scale-95 ${t.cardBg} ${t.cardBorder} ${t.mainText}`}
            >
              <Icon name="map" size={18} /> 周邊
            </button>
            <button
              type="button"
              data-testid="place-detail-copy-button"
              onClick={() => onCopy?.(item)}
              className={`flex min-h-11 items-center justify-center gap-1.5 rounded-xl border px-3 text-sm font-bold active:scale-95 ${t.cardBg} ${t.cardBorder} ${t.mainText}`}
            >
              <Icon name="clipboard" size={18} /> 複製
            </button>
            <button
              type="button"
              data-testid="place-detail-delete-button"
              onClick={() => onDelete?.(item)}
              className="flex min-h-11 items-center justify-center gap-1.5 rounded-xl border border-red-500/25 bg-red-500/10 px-3 text-sm font-bold text-red-700 active:scale-95 dark:text-red-200"
            >
              <Icon name="trash" size={18} /> 刪除
            </button>
          </section>
          <section className="p-4 md:p-5">
            {item.placePhoto?.url ? (
              <button
                type="button"
                onClick={() => onViewPhoto?.({
                  url: String(item.placePhoto.url),
                  title: `${displayName} 封面照片`,
                })}
                className="group relative block aspect-video w-full overflow-hidden rounded-2xl border border-black/10 bg-slate-900 text-left shadow-sm active:scale-[0.995]"
                title="點擊放大封面照片"
              >
                <img
                  loading="lazy"
                  src={String(item.placePhoto.url)}
                  alt={`${displayName} 封面照片`}
                  className="h-full w-full object-cover transition-transform duration-300 group-hover:scale-[1.02]"
                />
                <span className="absolute left-3 top-3 rounded-full bg-black/65 px-2.5 py-1 text-xs font-bold text-white backdrop-blur-sm">封面照片</span>
                <span className="absolute bottom-3 right-3 rounded-full bg-black/65 px-2.5 py-1 text-xs font-bold text-white backdrop-blur-sm">點擊放大</span>
              </button>
            ) : (
              <div className={`flex w-full flex-col items-center justify-center rounded-2xl border border-dashed p-4 ${t.cardBg} ${t.cardBorder}`}>
                <Icon name="location" size={24} className="text-(--travel-link)" />
                <p className={`mt-2 text-xs font-bold ${t.mainText}`}>尚未設定封面照片</p>
                <p className={`mt-1 text-xs ${t.subText}`}>可放店面、入口、集合點或代表餐點</p>
              </div>
            )}

            {(Array.isArray(item.tags) && item.tags.length > 0) ? (
              <div className="mt-3 flex flex-wrap gap-1.5">
                {item.tags.map((tag, index) => (
                  <span key={`detail-tag-${index}`} className="rounded-md border border-blue-500/20 bg-blue-500/10 px-2 py-0.5 text-xs font-bold text-(--travel-link)">
                    {String(tag)}
                  </span>
                ))}
              </div>
            ) : null}
          </section>

          <section className="grid gap-3 px-4 pb-4 md:grid-cols-2 md:px-5 md:pb-5">
            <button
              type="button"
              onClick={() => menuResources.length > 0 ? onViewMenu?.(item) : onEdit?.()}
              className={`flex min-h-24 items-center gap-3 rounded-2xl border p-4 text-left active:scale-[0.99] ${menuResources.length > 0 ? 'border-orange-500/25 bg-orange-500/10' : `${t.cardBg} ${t.cardBorder}`}`}
            >
              <span className="flex h-12 w-12 shrink-0 items-center justify-center rounded-2xl bg-(--travel-warm) text-(--travel-rust)"><Icon name="food" size={23} /></span>
              <span className="min-w-0 flex-1">
                <span className={`block text-sm font-black ${menuResources.length > 0 ? 'text-(--travel-rust)' : t.mainText}`}>菜單</span>
                <span className={`mt-1 block text-xs ${t.subText}`}>
                  {menuResources.length > 0 ? `${menuResources.length} 筆圖片、PDF 或網址` : '尚未加入，點擊前往編輯'}
                </span>
              </span>
              <span className={menuResources.length > 0 ? 'text-(--travel-rust)' : t.subText}>›</span>
            </button>

            <div className={`min-h-24 rounded-2xl border p-4 ${t.cardBg} ${t.cardBorder}`}>
              <div className="flex items-start gap-3">
                <span className="flex h-12 w-12 shrink-0 items-center justify-center rounded-2xl bg-(--travel-wash) text-(--travel-link)"><Icon name="location" size={23} /></span>
                <div className="min-w-0 flex-1">
                  <p className={`text-sm font-black ${t.mainText}`}>定位資訊</p>
                  <p className={`mt-1 line-clamp-2 text-xs leading-relaxed ${t.subText}`}>
                    {locationText || '尚未儲存地址或座標'}
                  </p>
                  {hasCustomNavigation ? <p className="mt-1 text-xs font-bold text-(--travel-link)">已設定自訂導航點</p> : null}
                </div>
              </div>
              <div className="mt-3 flex gap-2">
                <button
                  type="button"
                  onClick={() => openExternalUrl(getPlaceMapUrl(item))}
                  className="min-h-10 flex-1 rounded-xl border border-blue-500/25 bg-blue-500/10 px-3 text-xs font-bold text-(--travel-link) active:scale-95"
                >
                  查看定位
                </button>
                <button
                  type="button"
                  onClick={handleCopyLocation}
                  disabled={!locationText}
                  className={`min-h-10 flex-1 rounded-xl border px-3 text-xs font-bold active:scale-95 disabled:opacity-40 ${t.cardBg} ${t.cardBorder} ${t.mainText}`}
                >
                  {copiedLocation ? '已複製' : '複製地址'}
                </button>
              </div>
            </div>
          </section>

          {item.memo ? (
            <section className="px-4 pb-4 md:px-5 md:pb-5">
              <div className={`rounded-2xl border p-4 ${t.cardBg} ${t.cardBorder}`}>
                <div className="mb-2 flex items-center gap-2">
                  <span>📝</span>
                  <h3 className={`text-xs font-bold ${t.mainText}`}>行程筆記</h3>
                </div>
                <p data-testid="place-detail-note" className={`whitespace-pre-wrap wrap-break-word text-xs leading-relaxed ${t.mainText}`}>{String(item.memo)}</p>
              </div>
            </section>
          ) : null}

          {practicalResources.length > 0 ? (
            <section className="px-4 pb-4 md:px-5 md:pb-5">
              <h3 className={`mb-2 text-xs font-bold uppercase tracking-wider ${t.subText}`}>實用連結</h3>
              <div className="space-y-2">
                {practicalResources.map((resource) => {
                  const meta = getPlaceResourceMeta(resource);
                  return (
                    <button
                      key={String(resource.id || resource.url)}
                      type="button"
                      onClick={() => onOpenResource?.(resource)}
                      className={`flex min-h-14 w-full items-center gap-3 rounded-2xl border px-4 text-left active:scale-[0.99] ${t.cardBg} ${t.cardBorder}`}
                    >
                      <span className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-blue-500/10 text-xl">{meta.icon}</span>
                      <span className="min-w-0 flex-1">
                        <span className={`block truncate text-sm font-bold ${t.mainText}`}>{String(resource.title || meta.label)}</span>
                        <span className={`mt-0.5 block text-xs ${t.subText}`}>{meta.label}</span>
                      </span>
                      <span className={t.subText}>↗</span>
                    </button>
                  );
                })}
              </div>
            </section>
          ) : null}

          {(referenceImages.length > 0 || referenceResources.length > 0) ? (
            <section className="px-4 pb-4 md:px-5 md:pb-5">
              <h3 className={`mb-2 text-xs font-bold uppercase tracking-wider ${t.subText}`}>參考資料</h3>
              {referenceImages.length > 0 ? (
                <div className="grid grid-cols-2 gap-2 sm:grid-cols-3">
                  {referenceImages.map((resource) => (
                    <button
                      key={String(resource.id || resource.url)}
                      type="button"
                      onClick={() => onViewPhoto?.({ url: String(resource.url), title: String(resource.title || '參考照片') })}
                      className="relative aspect-4/3 overflow-hidden rounded-2xl border border-black/10 bg-slate-900 active:scale-[0.99]"
                    >
                      <img loading="lazy" src={String(resource.url)} alt={String(resource.title || '參考照片')} className="h-full w-full object-cover" />
                      <span className="absolute inset-x-0 bottom-0 truncate bg-black/65 px-2 py-1.5 text-left text-xs font-bold text-white">{String(resource.title || '參考照片')}</span>
                    </button>
                  ))}
                </div>
              ) : null}
              {referenceResources.length > 0 ? (
                <div className={`${referenceImages.length > 0 ? 'mt-3' : ''} space-y-2`}>
                  {referenceResources.map((resource) => {
                    const meta = getPlaceResourceMeta(resource);
                    return (
                      <button
                        key={String(resource.id || resource.url)}
                        type="button"
                        onClick={() => onOpenResource?.(resource)}
                        className={`flex min-h-13 w-full items-center gap-3 rounded-2xl border px-4 text-left active:scale-[0.99] ${t.cardBg} ${t.cardBorder}`}
                      >
                        <span className="flex h-9 w-9 shrink-0 items-center justify-center rounded-xl bg-slate-500/10 text-lg">{meta.icon}</span>
                        <span className="min-w-0 flex-1">
                          <span className={`block truncate text-xs font-bold ${t.mainText}`}>{String(resource.title || meta.label)}</span>
                          <span className={`mt-0.5 block text-xs ${t.subText}`}>{isPdfPlaceResource(resource) ? 'PDF 文件' : meta.label}</span>
                        </span>
                        <span className={t.subText}>↗</span>
                      </button>
                    );
                  })}
                </div>
              ) : null}
            </section>
          ) : null}

          <section className="px-4 pb-5 md:px-5">
            <button
              type="button"
              onClick={handleToggleGoogle}
              className={`flex min-h-14 w-full items-center gap-3 rounded-2xl border px-4 text-left active:scale-[0.99] ${t.cardBg} ${t.cardBorder}`}
              aria-expanded={showGoogleSection}
            >
              <span className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-amber-500/10 text-xl">⭐</span>
              <span className="min-w-0 flex-1">
                <span className={`block text-sm font-black ${t.mainText}`}>Google 評價與參考照片</span>
                <span className={`mt-0.5 block text-xs ${t.subText}`}>較少使用，展開時才載入</span>
              </span>
              <span className={`transition-transform ${showGoogleSection ? 'rotate-180' : ''} ${t.subText}`}>⌄</span>
            </button>

            {showGoogleSection ? (
              <div className={`mt-2 rounded-2xl border p-4 ${t.cardBg} ${t.cardBorder}`}>
                {isFetchingGoogle ? (
                  <div className="py-8 text-center">
                    <div className="text-2xl animate-pulse">⭐</div>
                    <p className="mt-2 text-xs font-bold text-(--travel-link)">讀取 Google 資訊中…</p>
                  </div>
                ) : googleError ? (
                  <div className="py-5 text-center">
                    <p className="text-xs font-bold text-red-500">{String(googleError)}</p>
                    <button type="button" onClick={() => onLoadGoogle?.(item)} className="mt-3 rounded-xl bg-blue-600 px-4 py-2 text-xs font-bold text-white">重新載入</button>
                  </div>
                ) : googlePlace ? (
                  <div className="space-y-4">
                    <div className="flex flex-wrap items-center gap-2">
                      {googlePlace.rating ? <span className="rounded-lg border border-orange-500/20 bg-orange-500/10 px-2.5 py-1 text-xs font-bold text-(--travel-rust)">⭐ {String(googlePlace.rating)}</span> : null}
                      {googlePlace.user_ratings_total ? <span className={`text-xs font-bold ${t.subText}`}>{String(googlePlace.user_ratings_total)} 則評論</span> : null}
                      {googlePlace.opening_hours?.open_now !== undefined ? (
                        <span className={`rounded-lg px-2.5 py-1 text-xs font-bold ${googlePlace.opening_hours.open_now ? 'bg-(--travel-wash) text-(--travel-link)' : 'bg-red-500/10 text-red-500'}`}>
                          {googlePlace.opening_hours.open_now ? '營業中' : '目前休息'}
                        </span>
                      ) : null}
                    </div>

                    {googlePhotos.length > 0 ? (
                      <div>
                        <p className={`mb-2 text-xs font-bold ${t.subText}`}>參考照片</p>
                        <div className="flex gap-2 overflow-x-auto pb-1 scrollbar-hide">
                          {googlePhotos.map((photo, index) => {
                            const photoUrl = photo.getUrl({ maxWidth: 900, maxHeight: 700 });
                            return (
                              <button
                                key={`google-photo-${index}`}
                                type="button"
                                onClick={() => onViewPhoto?.({ url: photoUrl, title: `${displayName} Google 參考照片 ${index + 1}` })}
                                className="h-24 w-36 shrink-0 overflow-hidden rounded-xl border border-black/10 bg-slate-900 active:scale-[0.99]"
                              >
                                <img src={photoUrl} alt="Google 參考照片" className="h-full w-full object-cover" />
                              </button>
                            );
                          })}
                        </div>
                      </div>
                    ) : null}

                    {googleReviews.length > 0 ? (
                      <div>
                        <p className={`mb-2 text-xs font-bold ${t.subText}`}>近期評論摘要</p>
                        <div className="space-y-2">
                          {googleReviews.map((review, index) => (
                            <div key={`google-review-${index}`} className={`rounded-xl border p-3 ${t.itemBg} ${t.cardBorder}`}>
                              <div className="flex items-center justify-between gap-3">
                                <p className={`truncate text-xs font-bold ${t.mainText}`}>{String(review.author_name || 'Google 使用者')}</p>
                                <span className="shrink-0 text-xs text-(--travel-rust)">⭐ {String(review.rating || '')}</span>
                              </div>
                              {review.text ? <p className={`mt-1 line-clamp-3 text-xs leading-relaxed ${t.subText}`}>{String(review.text)}</p> : null}
                            </div>
                          ))}
                        </div>
                      </div>
                    ) : null}

                    {googlePlace.url ? (
                      <button type="button" onClick={() => openExternalUrl(googlePlace.url)} className="w-full rounded-xl border border-blue-500/25 bg-blue-500/10 py-2.5 text-xs font-bold text-(--travel-link)">
                        在 Google Maps 查看完整資訊 ↗
                      </button>
                    ) : null}

                    {googlePhotos.length === 0 && googleReviews.length === 0 && !googlePlace.rating ? (
                      <p className={`py-4 text-center text-xs ${t.subText}`}>Google 沒有回傳可顯示的評論或照片。</p>
                    ) : null}
                  </div>
                ) : (
                  <div className="py-5 text-center">
                    <p className={`text-xs ${t.subText}`}>尚未載入 Google 資訊。</p>
                    <button type="button" onClick={() => onLoadGoogle?.(item)} className="mt-3 rounded-xl bg-blue-600 px-4 py-2 text-xs font-bold text-white">載入</button>
                  </div>
                )}
              </div>
            ) : null}
          </section>
        </div>

        <div className={`flex gap-2 border-t px-4 pt-3 pb-[max(0.75rem,env(safe-area-inset-bottom))] md:px-5 md:pb-3 ${t.cardBg} ${t.cardBorder}`}>
          <button type="button" onClick={onClose} className={`min-h-11 flex-1 rounded-xl border text-xs font-bold ${t.cardBg} ${t.cardBorder} ${t.mainText}`}>關閉</button>
          <button type="button" data-testid="place-detail-edit-button" onClick={onEdit} className="inline-flex min-h-11 flex-1 items-center justify-center gap-2 rounded-xl bg-(--travel-brand-600) text-sm font-bold text-white active:scale-95"><Icon name="edit" size={17} /> 編輯景點</button>
        </div>
      </div>
    </div>
  );
};

const formatRouteMinutes = (minutes) => {
  const safeMinutes = Math.max(0, Math.round(Number(minutes) || 0));
  if (safeMinutes < 60) return `${safeMinutes} 分鐘`;
  const hours = Math.floor(safeMinutes / 60);
  const remaining = safeMinutes % 60;
  return remaining > 0 ? `${hours} 小時 ${remaining} 分` : `${hours} 小時`;
};

const formatRouteDistance = (meters) => {
  const safeMeters = Math.max(0, Number(meters) || 0);
  if (safeMeters < 1000) return `${Math.round(safeMeters)} 公尺`;
  return `${(safeMeters / 1000).toFixed(safeMeters >= 10000 ? 1 : 2)} 公里`;
};

const getOptimizationAssessment = ({ savedMinutes, savedMeters, savedPercent, movedCount }) => {
  if (movedCount === 0 || (savedMinutes <= 1 && savedMeters <= 300)) {
    return {
      level: 'already-good',
      title: '目前順序已接近最佳',
      description: '固定第一站與最後一站後，中間景點沒有更好的排列，建議維持原順序。',
      className: 'border-(--travel-border) bg-(--travel-canvas) text-(--travel-muted-ink)',
    };
  }
  if (savedMinutes >= 15 || savedPercent >= 10 || savedMeters >= 5000) {
    return {
      level: 'recommended',
      title: '值得套用',
      description: '預估可明顯減少移動時間，且不會改變第一站與最後一站。',
      className: 'border-emerald-500/30 bg-emerald-500/10 text-(--travel-link)',
    };
  }
  if (savedMinutes >= 5 || savedPercent >= 5 || savedMeters >= 1000) {
    return {
      level: 'moderate',
      title: '可小幅改善',
      description: '路線有改善，但節省幅度有限；可依景點偏好決定是否套用。',
      className: 'border-blue-500/30 bg-blue-500/10 text-(--travel-link)',
    };
  }
  return {
    level: 'minor',
    title: '改善不明顯',
    description: '雖然順序有變動，但節省時間很少，通常不值得打亂原本安排。',
    className: 'border-amber-500/30 bg-amber-500/10 text-(--travel-rust)',
  };
};

// Directions and the preview can both outlive a collaborator's edit. Only
// apply the proposed order and schedule to the latest version of each stop.
const applyRouteToCurrentItems = (current, expected, proposed) => {
  if (!sameSchedule(expected, current)) return null;

  const byId = new globalThis.Map(current.map((item) => [item.id, item]));
  if (byId.size !== current.length) return null;
  return proposed.map((stop) => {
    const item = { ...byId.get(stop.id) };
    for (const field of ['time', 'nextLeg']) {
      if (stop[field] === undefined) delete item[field];
      else item[field] = stop[field];
    }
    return item;
  });
};

const RouteOptimizationPreviewModal = ({ preview, onClose, onApply, onChooseSegment, t }) => {
  const [recalculate, setRecalculate] = useState(false);

  const {
    dayTitle,
    originalItems,
    optimizedItems,
    schedule,
    before,
    after,
    savedMinutes,
    savedMeters,
    savedPercent,
    movedCount,
    assessment,
    warnings,
  } = preview;

  const canApply = movedCount > 0 && (savedMinutes > 0 || savedMeters > 300);
  const previewItems = recalculate ? schedule.items : optimizedItems;
  const issues = summarizeDay(previewItems, preview.durations).warnings;

  return (
    <div
      style={{ zIndex: 10050, touchAction: 'none' }}
      className="fixed inset-0 bg-black/70 backdrop-blur-md flex items-center justify-center p-4 overflow-hidden"
      onClick={onClose}
    >
      <div
        role="dialog"
        aria-modal="true"
        aria-labelledby="route-preview-heading"
        style={{ touchAction: 'auto' }}
        className={`w-full max-w-2xl max-h-[92vh] overflow-hidden rounded-3xl border shadow-2xl flex flex-col ${t.modalBg} ${t.cardBorder}`}
        onClick={(event) => event.stopPropagation()}
      >
        <div className={`p-5 md:p-6 border-b flex items-start justify-between gap-4 ${t.headerBg} ${t.cardBorder}`}>
          <div>
            <div className="flex items-center gap-2 mb-1">
              <Icon name="map" size={22} />
              <h2 id="route-preview-heading" className={`text-xl font-black ${t.mainText}`}>智慧排路線預覽</h2>
            </div>
            <p className={`text-xs leading-5 ${t.subText}`}>
              {dayTitle} · 第 {preview.start + 1} 至 {preview.start + previewItems.length} 站
              {preview.originalDay.length > 4 && (
                <button type="button" onClick={onChooseSegment}
                  className="ml-2 min-h-11 font-bold text-(--travel-link)">重選區段</button>
              )}
            </p>
          </div>
          <button
            onClick={onClose}
            className={`w-10 h-10 rounded-full flex items-center justify-center bg-slate-500/10 hover:bg-red-500 hover:text-white transition-colors ${t.subText}`}
          >
            <Icon name="close" size={20} title="關閉路線預覽" />
          </button>
        </div>

        <div className="flex-1 overflow-y-auto p-5 md:p-6 space-y-5 scrollbar-hide">
          <div className={`rounded-2xl border p-4 ${assessment.className}`}>
            <p className="font-black text-sm">{assessment.title}</p>
            <p className="text-xs mt-1 leading-5 opacity-90">{assessment.description}</p>
          </div>

          <div className="grid grid-cols-2 gap-3">
            <div className={`rounded-2xl border p-4 ${t.cardBg} ${t.cardBorder}`}>
              <p className={`text-xs uppercase tracking-wider font-bold ${t.subText}`}>原路線</p>
              <p className={`text-lg font-black mt-1 ${t.mainText}`}>{formatRouteMinutes(before.minutes)}</p>
              <p className={`text-xs mt-1 ${t.subText}`}>{formatRouteDistance(before.meters)}</p>
            </div>
            <div className={`rounded-2xl border p-4 ${t.cardBg} ${t.cardBorder}`}>
              <p className="text-xs uppercase tracking-wider font-bold text-(--travel-link)">建議路線</p>
              <p className="text-lg font-black mt-1 text-(--travel-link)">{formatRouteMinutes(after.minutes)}</p>
              <p className={`text-xs mt-1 ${t.subText}`}>{formatRouteDistance(after.meters)}</p>
            </div>
          </div>

          <div className={`rounded-2xl border p-4 ${t.cardMetaBg} ${t.cardBorder}`}>
            <div className="grid grid-cols-3 gap-3 text-center">
              <div>
                <p className={`text-xs font-bold ${t.subText}`}>預估省下</p>
                <p className={`text-sm font-black mt-1 ${savedMinutes > 0 ? 'text-(--travel-link)' : t.mainText}`}>
                  {savedMinutes > 0 ? formatRouteMinutes(savedMinutes) : '0 分鐘'}
                </p>
              </div>
              <div>
                <p className={`text-xs font-bold ${t.subText}`}>距離變化</p>
                <p className={`text-sm font-black mt-1 ${savedMeters > 0 ? 'text-(--travel-link)' : savedMeters < 0 ? 'text-(--travel-rust)' : t.mainText}`}>
                  {savedMeters > 0
                    ? `減少 ${formatRouteDistance(savedMeters)}`
                    : savedMeters < 0
                      ? `增加 ${formatRouteDistance(Math.abs(savedMeters))}`
                      : '持平'}
                </p>
              </div>
              <div>
                <p className={`text-xs font-bold ${t.subText}`}>調整站點</p>
                <p className={`text-sm font-black mt-1 ${t.mainText}`}>{movedCount} 站</p>
              </div>
            </div>
            <p className={`text-xs mt-3 text-center ${t.subText}`}>
              預估車程縮短 {Math.max(0, savedPercent).toFixed(1)}%
            </p>
          </div>

          <div>
            {canApply && (
              <div className={`mb-4 rounded-xl border px-3 pb-2 ${t.cardBg} ${t.cardBorder}`}>
                <label className={`flex min-h-11 items-center gap-2 text-sm font-bold ${t.mainText}`}>
                  <input
                    type="checkbox"
                    className="h-5 w-5 shrink-0 accent-blue-600"
                    disabled={Boolean(schedule.error)}
                    checked={recalculate}
                    aria-describedby="route-time-choice"
                    onChange={(event) => setRecalculate(event.target.checked)}
                  />
                  重新計算抵達時間
                </label>
                <p id="route-time-choice" className={`text-xs leading-5 ${t.subText}`}>
                  {schedule.error === 'MISSING_TIME' ? '若要重算，請先設定第一站的抵達時間。'
                    : schedule.error === 'OVERNIGHT' ? '依車程推算會跨日，這次只調整順序。'
                      : recalculate ? '依停留、車程及緩衝試排，保留已鎖定時間。' : '保留每個景點原訂的抵達時間。'}
                </p>
              </div>
            )}
            <div className="flex items-center justify-between mb-3">
              <h3 className={`text-sm font-black ${t.mainText}`}>建議順序</h3>
              <span className={`text-xs font-bold ${t.subText}`}>標籤顯示站點前後順序</span>
            </div>
            <div className="space-y-2">
              {previewItems.map((item, index) => {
                const originalIndex = originalItems.findIndex((candidate) => candidate.id === item.id);
                const originalTime = originalItems[originalIndex].time;
                const moved = originalIndex !== index;
                const isEndpoint = index === 0 || index === optimizedItems.length - 1;
                return (
                  <div key={`route-preview-${item.id}`} className={`rounded-xl border p-3 flex items-center gap-3 ${t.itemBg} ${t.cardBorder}`}>
                    <span className={`w-8 h-8 rounded-full flex items-center justify-center text-xs font-bold ${isEndpoint ? 'bg-slate-500 text-white' : 'bg-blue-600 text-white'}`}>
                      {index + 1}
                    </span>
                    <div className="flex-1 min-w-0">
                      <p className={`text-sm font-bold truncate ${t.mainText}`}>{String(item.customName || item.name)}</p>
                      <p className={`text-xs tabular-nums mt-0.5 ${t.subText}`}>
                        {isEndpoint && (index === 0 ? '固定起點 · ' : '固定終點 · ')}
                        {item.timeLocked && '已鎖定 · '}
                        {originalTime !== item.time && `${originalTime || '未設定'} → `}{item.time || '未設定'}
                      </p>
                      {issues.filter((entry) => entry.index === index).map((entry) =>
                        <p key={entry.text} className="mt-1 text-xs leading-5 text-(--travel-rust)">{entry.text}</p>)}
                    </div>
                    {moved ? (
                      <span className="text-xs font-bold px-2 py-1 rounded-lg bg-(--travel-warm) border border-(--travel-rust)/20 text-(--travel-rust) whitespace-nowrap">
                        原第 {originalIndex + 1} 站
                      </span>
                    ) : null}
                  </div>
                );
              })}
            </div>
          </div>

          {warnings.length > 0 ? (
            <div className="space-y-2">
              {warnings.map((warning, index) => (
                <div key={`route-warning-${index}`} className="rounded-xl border border-amber-500/30 bg-amber-500/10 p-3 text-xs leading-5 text-(--travel-rust)">
                  {warning}
                </div>
              ))}
            </div>
          ) : null}

          <div className={`rounded-xl border p-3 text-xs leading-5 ${t.cardBg} ${t.cardBorder} ${t.subText}`}>
            固定兩端，依 Google Maps 預估駕車時間排序。營業提醒只依你填寫的時段判斷。
          </div>
        </div>

        <div className={`p-5 border-t flex flex-col-reverse sm:flex-row justify-end gap-3 ${t.headerBg} ${t.cardBorder}`}>
          <button onClick={onClose} className={`px-5 py-3 rounded-xl text-sm font-bold ${t.mainText} hover:opacity-70`}>
            保留原路線
          </button>
          <button
            onClick={() => onApply(previewItems)}
            disabled={!canApply}
            className={`px-6 py-3 rounded-xl text-sm font-bold text-white shadow-lg transition-all ${canApply ? 'bg-blue-600 hover:bg-blue-500 active:scale-95 shadow-blue-500/30' : 'bg-slate-400 cursor-not-allowed opacity-60'}`}
          >
            {canApply ? (recalculate ? '套用順序與時間' : '只套用順序') : '目前不需調整'}
          </button>
        </div>
      </div>
    </div>
  );
};

const DEFAULT_META = {
  title: "未命名",
  destination: "",
  startDate: "",
  endDate: "",
  members: ["自己"],
  memberBudgets: { "自己": 10000 },
  transport: "汽車 🚗",
  themeColor: "#1e293b",
  dayThemes: {},
};

const toSafeList = (value) => (
  Array.isArray(value) ? value : Object.values(value || {})
);

const REMOTE_UPDATE_VISIBLE_MS = 2500;
const LOCAL_WRITE_SUPPRESSION_MS = 1500;

const hasDirtyBranches = (dirtyBranchesRef) => (
  Object.values(dirtyBranchesRef.current || {}).some(Boolean)
);

const normalizeChecklist = (value) => {
  const entries = Array.isArray(value)
    ? value.map((item, index) => [String(item?.id || `legacy_${index}`), item])
    : Object.entries(value || {});

  return entries
    .map(([key, rawItem]) => {
      const item = rawItem && typeof rawItem === 'object' ? rawItem : {};
      const text = String(item.text || '').trim();
      if (!text) return null;

      return {
        id: String(item.id || key),
        text,
        scope: item.scope === 'personal' ? 'personal' : 'shared',
        owner: String(item.owner || ''),
        assignee: String(item.assignee || '所有人'),
        category: String(item.category || 'todo'),
        important: Boolean(item.important),
        completed: Boolean(item.completed),
        completedAt: Number(item.completedAt) || null,
        completedBy: String(item.completedBy || ''),
        createdAt: Number(item.createdAt) || Date.now(),
        updatedAt: Number(item.updatedAt) || Number(item.createdAt) || Date.now(),
      };
    })
    .filter(Boolean);
};

const normalizeMeta = (value) => {
  const raw = value && typeof value === "object" ? value : {};
  const members = normalizeMembers(raw.members);
  const memberBudgets = { ...(raw.memberBudgets || {}) };
  members.forEach((member) => {
    if (!Number.isFinite(Number(memberBudgets[member]))) memberBudgets[member] = 10000;
  });

  return {
    ...DEFAULT_META,
    ...raw,
    members,
    memberBudgets,
    dayThemes: raw.dayThemes && typeof raw.dayThemes === "object" ? raw.dayThemes : {},
  };
};

const useRoomBranchSync = ({
  repository,
  branch,
  value,
  dirtyBranchesRef,
  writeVersionRef,
  lastLocalWriteAtRef,
  setSyncStatus,
}) => {
  useEffect(() => {
    if (!repository || value === null || !dirtyBranchesRef.current[branch]) return undefined;

    const version = (writeVersionRef.current[branch] || 0) + 1;
    writeVersionRef.current[branch] = version;
    lastLocalWriteAtRef.current = Date.now();
    setSyncStatus("saving");

    const timer = window.setTimeout(() => {
      const writeBranch = async () => {
        try {
          const method = `update${branch[0].toUpperCase()}${branch.slice(1)}`;
          if (branch === "meta") await repository.updateMeta(value, { keepPending: true });
          else await repository[method](value);
          if (writeVersionRef.current[branch] === version) {
            dirtyBranchesRef.current[branch] = false;
            lastLocalWriteAtRef.current = Date.now();
            setSyncStatus("saved");
          }
        } catch (error) {
          console.error(`Sync ${branch} failed:`, error);
          if (writeVersionRef.current[branch] === version) {
            dirtyBranchesRef.current[branch] = false;
            setSyncStatus("error");
          }
        }
      };
      void writeBranch();
    }, 250);

    return () => window.clearTimeout(timer);
  }, [branch, dirtyBranchesRef, lastLocalWriteAtRef, repository, setSyncStatus, value, writeVersionRef]);
};

const PLACE_ACTION_MENU_WIDTH = 176;
const PLACE_ACTION_MENU_ESTIMATED_HEIGHT = 232;
const PLACE_ACTION_MENU_MARGIN = 12;

// iOS Safari can deliver a synthetic click after a touch-driven drag release.
// Card/detail/action taps inside this window after drag end are treated as
// drag artifacts, not real taps, and are ignored.
const DRAG_CLICK_SUPPRESSION_MS = 300;

// A missing map response must not leave a loading badge on the day indefinitely.
const ROUTE_ESTIMATE_TIMEOUT_MS = 10000;

// Starts edge auto-scroll earlier and caps its speed so a long touch drag
// stays controllable near the top/bottom of the itinerary list.
const ITINERARY_DND_AUTO_SCROLLER_OPTIONS = {
  startFromPercentage: 0.2,
  maxScrollAtPercentage: 0.08,
  maxPixelScroll: 16,
  durationDampening: {
    stopDampeningAt: 800,
    accelerateAt: 300,
  },
};
const PLACE_ACTION_MENU_GAP = 8;

const TripDetailSkeleton = ({
  t,
  tripThemeColor,
  onBack,
}) => {
  const isMobileViewport = useMobileViewport();

  return (
    <div
    data-testid="trip-detail-skeleton"
    style={{ backgroundColor: tripThemeColor }}
    className={`fixed inset-0 flex flex-col font-sans overflow-hidden overscroll-none transition-colors duration-500 w-full max-w-[100vw] ${t.mainText}`}
  >
    <div className="flex-1 flex overflow-hidden">
      <div className={`flex w-full flex-col border-r md:w-2/3 lg:w-1/2 ${t.sidebarBg} ${t.cardBorder}`}>
        <div className={`relative z-40 shrink-0 border-b p-4 shadow-md backdrop-blur-2xl ${t.headerBg} ${t.cardBorder}`}>
          <div className="flex items-start justify-between gap-3">
            <div className="min-w-0 flex-1">
              <div className="flex items-center gap-2">
                <button
                  type="button"
                  onClick={onBack}
                  className={`mr-2 font-bold transition-opacity hover:opacity-70 ${t.subText}`}
                >
                  ◀ 返回
                </button>
                <SkeletonText lines={1} className="w-40 md:w-56" isLight={t.isLight} />
              </div>
              <SkeletonText lines={1} className="mt-2 w-56 md:w-72" isLight={t.isLight} />
            </div>
            <SkeletonButton
              className="h-11 w-11 shrink-0 rounded-2xl"
              isLight={t.isLight}
            />
          </div>
        </div>

        <div className={`md:hidden shrink-0 border-b px-4 py-3 ${t.headerBg} ${t.cardBorder}`}>
          <div className="flex gap-2 overflow-hidden">
            <SkeletonButton className="h-11 w-20 shrink-0" isLight={t.isLight} />
            <SkeletonButton className="h-11 w-20 shrink-0" isLight={t.isLight} />
            <SkeletonButton className="h-11 w-20 shrink-0" isLight={t.isLight} />
          </div>
        </div>

        <div className="scrollbar-hide flex-1 overflow-hidden">
          {isMobileViewport ? (
            <MobileTimelineSkeleton t={t} />
          ) : (
            <div className="p-4">
              <div
                data-testid="itinerary-skeleton-day"
                className={`min-w-85 max-w-85 rounded-(--travel-radius-card) border p-3 ${t.cardBg} ${t.cardBorder}`}
                aria-hidden="true"
              >
                <div className="mb-4 flex items-start justify-between gap-4">
                  <div className="min-w-0 flex-1">
                    <SkeletonText lines={2} className="w-52" isLight={t.isLight} />
                  </div>
                  <SkeletonButton className="h-8 w-24 shrink-0" isLight={t.isLight} />
                </div>
                <div className="space-y-3">
                  {Array.from({ length: 3 }).map((_, index) => (
                    <div
                      key={`itinerary-skeleton-place-${index}`}
                      data-testid="itinerary-skeleton-place"
                      className={`rounded-2xl border p-4 shadow-sm ${t.itemBg} ${t.cardBorder}`}
                    >
                      <div className="flex gap-4">
                        <div className={`h-10 w-10 shrink-0 rounded-xl motion-safe:animate-pulse ${t.isLight ? 'bg-slate-300/60' : 'bg-slate-700/60'}`} />
                        <div className="min-w-0 flex-1">
                          <SkeletonText lines={2} isLight={t.isLight} />
                          <div className="mt-3 flex gap-2">
                            <div className={`h-5 w-16 rounded-full motion-safe:animate-pulse ${t.isLight ? 'bg-slate-300/60' : 'bg-slate-700/60'}`} />
                            <div className={`h-5 w-20 rounded-full motion-safe:animate-pulse ${t.isLight ? 'bg-slate-300/60' : 'bg-slate-700/60'}`} />
                          </div>
                        </div>
                      </div>
                    </div>
                  ))}
                </div>
              </div>
            </div>
          )}
        </div>
      </div>
      <div className={`hidden flex-1 md:block ${t.mapBg}`} aria-hidden="true" />
    </div>
    </div>
  );
};

const TripDetail = ({
  tripId,
  journal,
  onRecordJourney,
  roomId: legacyRoomId,
  repository: providedRepository,
  capabilities: providedCapabilities,
  onBack,
  onUpdateTripMeta,
  onOpenReleaseNotes,
  onOpenFeatureIntroduction,
  onStartFeatureTour,
  onCheckUpdates,
  isCheckingUpdates,
  onTourAvailabilityChange,
  isOnline = true,
  tripAccessRole = '',
  onOpenSharing,
  accountUser,
  authLoading = false,
  authBusy = false,
  authError = '',
  onSignIn,
  onSignOut,
}) => {
  const roomId = String(tripId || legacyRoomId || '');
  const isExampleTrip = roomId === LOCAL_EXAMPLE_TRIP_ID;
  const repository = useMemo(
    () => providedRepository || (
      roomId ? createDefaultFirebaseTripRepository(roomId) : null
    ),
    [providedRepository, roomId],
  );
  const capabilities = useMemo(
    () => normalizeTripCapabilities(
      providedCapabilities || repository?.getCapabilities?.(),
    ),
    [providedCapabilities, repository],
  );
  const confirm = useConfirm();
  const toast = useToast();
  const isMobileViewport = useMobileViewport();
  const [isLoading, setIsLoading] = useState(true);

  const [meta, setMetaState] = useState(/** @type {any} */ (null));
  const [pendingPlaces, setPendingPlaces] = useState({});

  const [itinerary, setItineraryState] = useState(
    /** @type {Record<string, any[]>} */ ({ "Day 1": [] })
  );

  const [expenses, setExpensesState] = useState(/** @type {any[]} */ ([]));
  const [settlements, setSettlementsState] = useState(/** @type {any[]} */ ([]));
  const [tickets, setTicketsState] = useState(/** @type {any[]} */ ([]));
  const [checklistItems, setChecklistItemsState] = useState(/** @type {any[]} */ ([]));

  const [syncStatus, setSyncStatus] = useState("idle");
  const [loadError, setLoadError] = useState("");
  const dirtyBranchesRef = useRef({ meta: false, itinerary: false, expenses: false, settlements: false, tickets: false });
  const writeVersionRef = useRef({ meta: 0, itinerary: 0, expenses: 0, settlements: 0, tickets: 0 });
  const hasLoadedRoomRef = useRef(false);
  const lastLocalWriteAtRef = useRef(0);
  const remoteUpdateTimerRef = useRef(null);
  const checklistWriteVersionRef = useRef(0);
  const placeDeleteConfirmRef = useRef(false);
  const expenseDeleteConfirmRef = useRef(false);
  const ticketMutationRef = useRef(false);
  const ticketLoadedRoomRef = useRef('');
  const attachmentHydrationVersionRef = useRef(0);

  const setMeta = useCallback((updater) => {
    dirtyBranchesRef.current.meta = true;
    setMetaState(updater);
  }, []);

  const { change: setItinerary, receive: receiveItinerary } = useItineraryChanges({
    attachmentHydrationVersionRef, itinerary, meta, repository, dirtyBranchesRef, lastLocalWriteAtRef,
    setItineraryState, setSyncStatus, toast,
  });

  const setExpenses = useCallback((updater) => {
    dirtyBranchesRef.current.expenses = true;
    setExpensesState(updater);
  }, []);

  const [currentDay, setCurrentDay] = useState('');
  const [timeZone, setTimeZone] = useState(undefined);
  const [quickExpense, setQuickExpense] = useState(null);
  const journey = useJourney({ uid: accountUser?.uid, roomId, meta, isExampleTrip, timeZone, toast });
  const [activeTab, setActiveTab] = useState("plan");
  const [mapMode, setMapMode] = useState('none');
  const mapModeRef = useRef(mapMode);
  const [selectedMapPlaceId, setSelectedMapPlaceId] = useState('');
  const [mapOverviewRequest, setMapOverviewRequest] = useState(0);
  const [desktopMapFocused, setDesktopMapFocused] = useState(false);
  const mapCameraInteractionRef = useRef(0);
  const pendingMapFocusRef = useRef(null);

  const [editingItemData, setEditingItemData] = useState(/** @type {any} */ (null));
  const [viewingMemoItem, setViewingMemoItem] = useState(/** @type {any} */ (null));
  const [copyingItem, setCopyingItem] = useState(/** @type {any} */ (null));
  const [activePlaceActionMenu, setActivePlaceActionMenu] = useState(
    /** @type {{id: string, dayId: string, item: any, top: number, left: number, width: number, placement: 'top' | 'bottom'} | null} */ (null)
  );
  const [showExpenseModal, setShowExpenseModal] = useState(false);
  const [settlementMutationId, setSettlementMutationId] = useState('');
  const [editingExpense, setEditingExpense] = useState(/** @type {any} */ (null));
  const [ticketEditorState, setTicketEditorState] = useState(
    /** @type {{mode: 'create' | 'edit', ticket: any | null} | null} */ (null)
  );
  const [companionPickerKey, setCompanionPickerKey] = useState('');
  const companionTriggerRef = useRef(null);
  const companionWasOpenRef = useRef(false);
  const companionWarningRef = useRef('');
  const [showChecklistModal, setShowChecklistModal] = useState(false);
  const [fullscreenTicket, setFullscreenTicket] = useState(/** @type {any} */ (null));
  const [openingTicketId, setOpeningTicketId] = useState('');
  const ticketOpenRequestRef = useRef(null);
  const ticketReturnFocusRef = useRef(null);
  const cancelTicketOpen = useCallback(() => {
    const request = ticketOpenRequestRef.current;
    ticketOpenRequestRef.current = null;
    request?.popup?.close();
    setOpeningTicketId('');
  }, []);
  useEffect(() => () => cancelTicketOpen(), [roomId, repository, activeTab, cancelTicketOpen]);
  useEffect(() => { setFullscreenTicket(null); }, [roomId, repository]);
  const closeFullscreenTicket = useCallback(() => setFullscreenTicket(null), []);
  const openTicketImage = useCallback((ticket) => {
    cancelTicketOpen();
    ticketReturnFocusRef.current = document.activeElement;
    setFullscreenTicket(ticket);
  }, [cancelTicketOpen]);
  const [viewingPlacePhoto, setViewingPlacePhoto] = useState(
    /** @type {{url: string, title: string} | null} */ (null)
  );
  const [viewingPlaceResources, setViewingPlaceResources] = useState(
    /** @type {{item: any, mode: 'menu' | 'all'} | null} */ (null)
  );
  const [viewingPlaceDetail, setViewingPlaceDetail] = useState(
    /** @type {{dayId: string, item: any} | null} */ (null)
  );
  const [savedPlaceGoogleDetails, setSavedPlaceGoogleDetails] = useState(null);
  const [savedPlaceGoogleError, setSavedPlaceGoogleError] = useState('');
  const [isFetchingSavedPlaceGoogle, setIsFetchingSavedPlaceGoogle] = useState(false);
  const [arrivalPreview, setArrivalPreview] = useState(null);
  const [routeCache, setRouteCache] = useState({});
  const routeKeys = useMemo(() => Object.fromEntries(
    Object.entries(itinerary).map(([day, items]) => [day, getRouteKey(items)]),
  ), [itinerary]);
  const latestRouteKeys = useRef(routeKeys);
  React.useLayoutEffect(() => { latestRouteKeys.current = routeKeys; }, [routeKeys]);
  const { routeDurations, pendingRoutes } = useMemo(() => {
    const routeDurations = {};
    const pendingRoutes = {};
    for (const [day, route] of Object.entries(routeCache)) {
      if (route.key !== routeKeys[day]) continue;
      if (route.pending) pendingRoutes[day] = route.key;
      else routeDurations[day] = route.durations;
    }
    return { routeDurations, pendingRoutes };
  }, [routeKeys, routeCache]);
  const activePlaceActionMenuRef = useRef(null);
  const ignorePlaceActionScrollRef = useRef(false);
  const placeActionTriggerRefs = useRef({});
  const appearanceTriggerRef = useRef(null);
  const activeDraggableIdRef = useRef('');
  const dragReleaseAtRef = useRef(0);
  const isDragReleaseClick = useCallback(() => (
    Date.now() - dragReleaseAtRef.current < DRAG_CLICK_SUPPRESSION_MS
  ), []);

  // Tracks which touch identifier started on a drag handle, and (once the
  // sensor confirms a real lift) actively owns the current drag. On iOS
  // Safari, once a drag has lifted, that same touch sequence must stay under
  // the drag's control - if the page's own vertical scroll instead claims a
  // later touchmove for that identifier, the drag is left visually "stuck"
  // (never reaches a drop or a cancel) until an unrelated second touch picks
  // it back up. This does not touch drag/itinerary state or the library's
  // own handlers; it only decides whether to call preventDefault on native
  // scroll for the one touch identifier that is actively dragging.
  const pendingHandleTouchIdRef = useRef(/** @type {number | null} */ (null));
  const activeDragTouchIdRef = useRef(/** @type {number | null} */ (null));
  const activeDragTouchMoveListenerRef = useRef(/** @type {((event: TouchEvent) => void) | null} */ (null));

  const detachActiveDragTouchGuard = useCallback(() => {
    if (activeDragTouchMoveListenerRef.current) {
      document.removeEventListener('touchmove', activeDragTouchMoveListenerRef.current, { capture: false });
      activeDragTouchMoveListenerRef.current = null;
    }
    activeDragTouchIdRef.current = null;
  }, []);

  const attachActiveDragTouchGuard = useCallback((touchId) => {
    activeDragTouchIdRef.current = typeof touchId === 'number' ? touchId : null;
    if (activeDragTouchIdRef.current === null || activeDragTouchMoveListenerRef.current) return;

    const handleActiveDragTouchMove = (event) => {
      const activeId = activeDragTouchIdRef.current;
      if (activeId === null) return;
      const stillOwnsTouch = Array.from(event.touches || [])
        .some((touch) => touch.identifier === activeId);
      if (stillOwnsTouch && event.cancelable) event.preventDefault();
    };
    activeDragTouchMoveListenerRef.current = handleActiveDragTouchMove;
    document.addEventListener('touchmove', handleActiveDragTouchMove, { capture: false, passive: false });
  }, []);

  useEffect(() => {
    const handleHandleTouchStart = (event) => {
      const target = /** @type {unknown} */ (event.target);
      if (!(target instanceof Element) || !target.closest('[data-testid="place-drag-handle"]')) return;
      const touch = event.changedTouches?.[0];
      pendingHandleTouchIdRef.current = touch ? touch.identifier : null;
    };
    document.addEventListener('touchstart', handleHandleTouchStart, { capture: true, passive: true });
    return () => document.removeEventListener('touchstart', handleHandleTouchStart, { capture: true });
  }, []);

  useEffect(() => {
    const handleNativeTouchEnd = (event) => {
      if (isDndDebugEnabled() && activeDraggableIdRef.current) {
        traceDnd(event.type === 'touchcancel' ? 'touchcancel' : 'touchend');
      }
      const activeId = activeDragTouchIdRef.current;
      if (activeId === null) return;
      const touchEnded = Array.from(event.changedTouches || [])
        .some((touch) => touch.identifier === activeId);
      if (touchEnded) detachActiveDragTouchGuard();
    };
    document.addEventListener('touchend', handleNativeTouchEnd, { capture: true, passive: true });
    document.addEventListener('touchcancel', handleNativeTouchEnd, { capture: true, passive: true });
    return () => {
      document.removeEventListener('touchend', handleNativeTouchEnd, { capture: true });
      document.removeEventListener('touchcancel', handleNativeTouchEnd, { capture: true });
    };
  }, [detachActiveDragTouchGuard]);

  useEffect(() => () => detachActiveDragTouchGuard(), [detachActiveDragTouchGuard]);
  const registerPlaceActionTrigger = useCallback((actionMenuId, node) => {
    if (node) placeActionTriggerRefs.current[actionMenuId] = node;
    else delete placeActionTriggerRefs.current[actionMenuId];
  }, []);

  const placesLib = useMapsLibrary('places');
  const [exploreQuery, setExploreQuery] = useState("");

  const [exploreResults, setExploreResults] = useState(/** @type {any[]} */ ([]));
  const [exploreSearchStatus, setExploreSearchStatus] = useState('idle');
  const [selectedExploreItem, setSelectedExploreItem] = useState(/** @type {any} */ (null));
  const [exploreContext, setExploreContext] = useState({ scope: 'map' });
  const [detailedPlace, setDetailedPlace] = useState(/** @type {any} */ (null));
  const exploreRequestIdRef = useRef(0);
  const detailsRequestIdRef = useRef(0);

  const [isFetchingDetails, setIsFetchingDetails] = useState(false);
  const [exploreDetailsError, setExploreDetailsError] = useState('');
  const [isSavedItemModal, setIsSavedItemModal] = useState(false);
  const [isOptimizing, setIsOptimizing] = useState(false);
  const [optimizationPreview, setOptimizationPreview] = useState(null);
  const [routeDay, setRouteDay] = useState('');
  const [optimizationSummaries, setOptimizationSummaries] = useState({});
  const [backupItin, setBackupItin] = useState(/** @type {any} */ (null));

  const [isExporting, setIsExporting] = useState(false);
  const [showExportModal, setShowExportModal] = useState(false);
  const [showAppearanceDialog, setShowAppearanceDialog] = useState(false);
  const [weatherInfo, setWeatherInfo] = useState(
    /** @type {Record<string, {temp: string, rain: number}>} */ ({})
  );

  const clearExploreResults = useCallback(({ clearQuery = false } = {}) => {
    exploreRequestIdRef.current += 1;
    detailsRequestIdRef.current += 1;
    setSelectedExploreItem(null);
    setDetailedPlace(null);
    setExploreResults([]);
    setExploreSearchStatus('idle');
    setIsFetchingDetails(false);
    setExploreDetailsError('');
    if (clearQuery) setExploreQuery("");
  }, []);

  const resetExploreState = useCallback(() => {
    pendingMapFocusRef.current = null;
    setDesktopMapFocused(false);
    clearExploreResults({ clearQuery: true });
    setExploreContext({ scope: 'map' });
    setMapMode('none');
  }, [clearExploreResults]);


  const routesLib = useMapsLibrary('routes');
  const map = useMap('main-map');

  useEffect(() => {
    let cancelled = false;

    ticketLoadedRoomRef.current = '';
    attachmentHydrationVersionRef.current += 1;
    dirtyBranchesRef.current = { meta: false, itinerary: false, expenses: false, settlements: false, tickets: false };
    writeVersionRef.current = { meta: 0, itinerary: 0, expenses: 0, settlements: 0, tickets: 0 };
    hasLoadedRoomRef.current = false;
    lastLocalWriteAtRef.current = 0;
    checklistWriteVersionRef.current = 0;
    if (remoteUpdateTimerRef.current) {
      window.clearTimeout(remoteUpdateTimerRef.current);
      remoteUpdateTimerRef.current = null;
    }

    queueMicrotask(() => {
      if (cancelled) return;
      setLoadError("");
      setIsLoading(true);
      setSyncStatus("idle");
    });

    if (!repository || !roomId) {
      queueMicrotask(() => {
        if (cancelled) return;
        setMetaState({
          ...DEFAULT_META,
          title: "單機預覽模式 (無資料庫)",
          destination: "沖繩",
          startDate: "2026-09-20",
          endDate: "2026-09-24",
        });
        setItineraryState({ "Day 1": [] });
        setExpensesState([]);
        setSettlementsState([]);
        setTicketsState([]);
        setChecklistItemsState([]);
        ticketLoadedRoomRef.current = roomId;
        setIsLoading(false);
        setSyncStatus("saved");
      });
      return () => {
        cancelled = true;
      };
    }

    const unsubscribe = repository.subscribeTrip(
      (data) => {
        if (!data) {
          setLoadError("找不到這個旅程，可能已被刪除或你沒有讀取權限。");
          setIsLoading(false);
          return;
        }

        setLoadError("");
        const loadedMeta = normalizeMeta(data['meta']);
        // Keep the shared queue out of general trip settings, lobby cards and debounced writes.
        setPendingPlaces(loadedMeta.pendingPlaces || {});
        delete loadedMeta.pendingPlaces;
        const loadedItinerary = normalizeItinerary(data['itinerary'], loadedMeta);
        const loadedExpenses = toSafeList(data['expenses']);
        const loadedSettlements = toSafeList(data['settlements']);
        const loadedTickets = toSafeList(data['tickets']);
        const loadedChecklist = normalizeChecklist(data['checklist']);
        ticketLoadedRoomRef.current = roomId;

        if (!dirtyBranchesRef.current.meta) setMetaState(loadedMeta);
        receiveItinerary(loadedItinerary);
        const hydrationVersion = ++attachmentHydrationVersionRef.current;
        void hydrateProtectedPlaceImages(loadedItinerary, repository).then((hydrated) => {
          if (!cancelled && attachmentHydrationVersionRef.current === hydrationVersion) receiveItinerary(hydrated);
        });
        if (!dirtyBranchesRef.current.expenses) setExpensesState(loadedExpenses);
        if (!dirtyBranchesRef.current.settlements) setSettlementsState(loadedSettlements);
        if (!dirtyBranchesRef.current.tickets) setTicketsState(loadedTickets);
        setChecklistItemsState(loadedChecklist);

        if (!hasLoadedRoomRef.current) {
          hasLoadedRoomRef.current = true;
          setSyncStatus("saved");
        } else if (!hasDirtyBranches(dirtyBranchesRef)) {
          const isRecentLocalWrite = Date.now() - lastLocalWriteAtRef.current < LOCAL_WRITE_SUPPRESSION_MS;

          if (isRecentLocalWrite) {
            setSyncStatus((currentStatus) => (
              currentStatus === "saving" || currentStatus === "error"
                ? currentStatus
                : "saved"
            ));
          } else {
            setSyncStatus((currentStatus) => (
              currentStatus === "error" || currentStatus === "saving" ? currentStatus : "remote-updated"
            ));
            if (remoteUpdateTimerRef.current) {
              window.clearTimeout(remoteUpdateTimerRef.current);
            }
            remoteUpdateTimerRef.current = window.setTimeout(() => {
              setSyncStatus((currentStatus) => (
                currentStatus === "remote-updated" ? "saved" : currentStatus
              ));
              remoteUpdateTimerRef.current = null;
            }, REMOTE_UPDATE_VISIBLE_MS);
          }
        }

        setIsLoading(false);
      },
      (error) => {
        console.error("Load room failed:", error);
        setSyncStatus("error");
        setLoadError("旅程載入失敗，請確認連線後再試一次。");
        setIsLoading(false);
      }
    );

    return () => {
      cancelled = true;
      if (remoteUpdateTimerRef.current) {
        window.clearTimeout(remoteUpdateTimerRef.current);
        remoteUpdateTimerRef.current = null;
      }
      unsubscribe();
    };
  }, [receiveItinerary, repository, roomId]);

  useRoomBranchSync({
    repository,
    branch: "meta",
    value: meta,
    dirtyBranchesRef,
    writeVersionRef,
    lastLocalWriteAtRef,
    setSyncStatus,
  });
  useRoomBranchSync({
    repository,
    branch: "expenses",
    value: expenses,
    dirtyBranchesRef,
    writeVersionRef,
    lastLocalWriteAtRef,
    setSyncStatus,
  });
  useEffect(() => {
    if (meta && roomId) onUpdateTripMeta?.(roomId, meta);
  }, [meta, onUpdateTripMeta, roomId]);

  useEffect(() => {
    activePlaceActionMenuRef.current = activePlaceActionMenu;
  }, [activePlaceActionMenu]);

  const getPlaceActionMenuPosition = useCallback((trigger) => {
    const rect = trigger.getBoundingClientRect();
    const viewportWidth = window.innerWidth || document.documentElement.clientWidth || 390;
    const viewportHeight = window.innerHeight || document.documentElement.clientHeight || 844;
    const width = Math.min(
      PLACE_ACTION_MENU_WIDTH,
      Math.max(0, viewportWidth - (PLACE_ACTION_MENU_MARGIN * 2)),
    );
    const maxLeft = viewportWidth - width - PLACE_ACTION_MENU_MARGIN;
    const leftOfTrigger = rect.left - width - PLACE_ACTION_MENU_GAP;
    const left = leftOfTrigger >= PLACE_ACTION_MENU_MARGIN
      ? leftOfTrigger
      : Math.min(
        Math.max(PLACE_ACTION_MENU_MARGIN, rect.right - width),
        Math.max(PLACE_ACTION_MENU_MARGIN, maxLeft),
      );
    const bottomTop = rect.bottom + PLACE_ACTION_MENU_GAP;
    const hasRoomBelow = bottomTop + PLACE_ACTION_MENU_ESTIMATED_HEIGHT <= viewportHeight - PLACE_ACTION_MENU_MARGIN;
    const topPlacement = rect.top - PLACE_ACTION_MENU_ESTIMATED_HEIGHT - PLACE_ACTION_MENU_GAP;
    const top = hasRoomBelow
      ? bottomTop
      : Math.max(
        PLACE_ACTION_MENU_MARGIN,
        Math.min(topPlacement, viewportHeight - PLACE_ACTION_MENU_ESTIMATED_HEIGHT - PLACE_ACTION_MENU_MARGIN),
      );

    return {
      top,
      left,
      width,
      placement: hasRoomBelow ? 'bottom' : 'top',
    };
  }, []);

  const closePlaceActionMenu = useCallback(({ restoreFocus = false } = {}) => {
    const currentMenu = activePlaceActionMenuRef.current;
    ignorePlaceActionScrollRef.current = false;
    const visibleTrigger = Array.from(
      document.querySelectorAll('[data-testid="place-action-menu-trigger"]'),
    ).find((node) => (
      node instanceof HTMLElement
      && node.getClientRects().length > 0
      && node.getAttribute('aria-expanded') === 'true'
    ));
    const trigger = visibleTrigger || (currentMenu?.id
      ? placeActionTriggerRefs.current[currentMenu.id]
      : null);
    if (restoreFocus) {
      trigger?.focus?.({ preventScroll: true });
    }
    setActivePlaceActionMenu(null);

    if (restoreFocus && trigger) {
      window.requestAnimationFrame(() => {
        if (document.activeElement !== trigger) trigger.focus?.({ preventScroll: true });
      });
    }
  }, []);

  const openPlaceActionMenu = useCallback((event, dayId, item) => {
    event.preventDefault();
    event.stopPropagation();
    if (isDragReleaseClick()) return;

    const menuId = `${String(dayId)}-${String(item?.id || item?.place_id || item?.name || '')}`;
    if (activePlaceActionMenuRef.current?.id === menuId) {
      closePlaceActionMenu();
      return;
    }

    const trigger = event.currentTarget;
    ignorePlaceActionScrollRef.current = true;
    window.requestAnimationFrame(() => {
      window.requestAnimationFrame(() => {
        ignorePlaceActionScrollRef.current = false;
      });
    });
    setActivePlaceActionMenu({
      id: menuId,
      dayId: String(dayId),
      item,
      ...getPlaceActionMenuPosition(trigger),
    });
  }, [closePlaceActionMenu, getPlaceActionMenuPosition, isDragReleaseClick]);

  const handleItineraryWheel = useCallback((event) => {
    const deltaX = Number(event.deltaX || 0);
    const deltaY = Number(event.deltaY || 0);
    const absX = Math.abs(deltaX);
    const absY = Math.abs(deltaY);

    if (event.shiftKey && absY > 0) {
      event.preventDefault();
      event.currentTarget.scrollBy({ left: deltaY, behavior: 'auto' });
      return;
    }

    if (absX > absY && absX > 0) {
      event.preventDefault();
      event.currentTarget.scrollBy({ left: deltaX, behavior: 'auto' });
    }
  }, []);

  const focusPlaceSearchInput = useCallback((dayId) => {
    if (typeof document === 'undefined') return;
    const targetDayId = String(dayId);
    const input = Array.from(document.querySelectorAll('[data-testid="place-search-input"]'))
      .find((node) => node instanceof HTMLElement && node.dataset.dayId === targetDayId);

    input?.scrollIntoView?.({ block: 'center', inline: 'nearest' });
    input?.focus?.();
  }, []);

  useEffect(() => {
    if (!activePlaceActionMenu) return undefined;

    const handlePointerDown = (event) => {
      const target = event.target;
      if (!(target instanceof Element)) return;
      if (
        target.closest('[data-testid="place-action-menu"]')
        || target.closest('[data-testid="place-action-menu-trigger"]')
      ) {
        return;
      }

      closePlaceActionMenu();
    };

    const handleKeyDown = (event) => {
      if (event.key === 'Escape') {
        closePlaceActionMenu({ restoreFocus: true });
      }
    };

    const handleLayoutChange = () => closePlaceActionMenu();
    const handleScroll = () => {
      if (ignorePlaceActionScrollRef.current) return;
      closePlaceActionMenu();
    };

    document.addEventListener('pointerdown', handlePointerDown, true);
    document.addEventListener('keydown', handleKeyDown);
    window.addEventListener('resize', handleLayoutChange);
    window.addEventListener('orientationchange', handleLayoutChange);
    window.addEventListener('scroll', handleScroll, true);

    return () => {
      document.removeEventListener('pointerdown', handlePointerDown, true);
      document.removeEventListener('keydown', handleKeyDown);
      window.removeEventListener('resize', handleLayoutChange);
      window.removeEventListener('orientationchange', handleLayoutChange);
      window.removeEventListener('scroll', handleScroll, true);
    };
  }, [activePlaceActionMenu, closePlaceActionMenu]);

  useEffect(() => {
    closePlaceActionMenu();
  }, [activeTab, closePlaceActionMenu, copyingItem, currentDay, editingItemData, viewingPlaceDetail]);

  const membersList = useMemo(() => normalizeMembers(meta?.members), [meta]);
  const companion = useCompanionIdentity({
    source: isExampleTrip ? 'example' : 'firebase',
    uid: authLoading ? '' : accountUser?.uid,
    tripId: roomId,
    members: membersList,
    ready: !isLoading && !loadError && Boolean(meta) && ticketLoadedRoomRef.current === roomId,
    displayName: accountUser?.displayName,
  });
  const showCompanionIntroduction = companion.ready && !companion.known
    && !companion.skipped && membersList.length > 0;
  const showCompanionPicker = companion.ready && (
    showCompanionIntroduction || companionPickerKey === companion.key
  );
  const requestCompanion = useCallback((eventOrElement) => {
    if (!companion.ready) return;
    const trigger = eventOrElement?.currentTarget || eventOrElement;
    if (trigger instanceof HTMLElement) {
      trigger.focus({ preventScroll: true });
      companionTriggerRef.current = trigger;
    }
    setCompanionPickerKey(companion.key);
  }, [companion.ready, companion.key]);
  useEffect(() => {
    if (showCompanionPicker) {
      companionWasOpenRef.current = true;
      return;
    }
    if (!companionWasOpenRef.current) return;
    companionWasOpenRef.current = false;
    const trigger = companionTriggerRef.current;
    const fallback = [...document.querySelectorAll('[data-testid="back-to-lobby"]')]
      .find(element => element.getClientRects().length > 0);
    (trigger?.isConnected ? trigger : fallback)?.focus({ preventScroll: true });
    companionTriggerRef.current = null;
  }, [showCompanionPicker]);
  useEffect(() => {
    if (showCompanionPicker) return;
    const warning = companion.ready && (companion.invalidated || companion.storageError)
      ? JSON.stringify([companion.key, companion.invalidated, companion.storageError, companion.member]) : '';
    if (!warning || warning === companionWarningRef.current) {
      if (!warning) companionWarningRef.current = '';
      return;
    }
    companionWarningRef.current = warning;
    toast.info({
      title: companion.invalidated ? '請重新確認旅伴' : '無法記住旅伴設定',
      description: companion.invalidated
        ? '原旅伴已不在名單中。可在旅程設定更正，或在需要本人歸屬時選擇。'
        : companion.member
          ? '本次已確認的選擇仍可使用；重新載入後請再確認設定。'
          : '無法確認瀏覽器已記住的旅伴；重新載入後請再次檢查設定。',
    });
  }, [showCompanionPicker, companion.ready, companion.key, companion.invalidated, companion.storageError, companion.member, toast]);

  const existingDays = useMemo(() => sortDayIds(Object.keys(itinerary)), [itinerary]);
  useEffect(() => {
    if (typeof onTourAvailabilityChange !== 'function') return undefined;

    const availability = {
      roomId,
      ready: !isLoading && Boolean(meta) && !loadError && !showCompanionPicker,
      blockingEditor: Boolean(
        editingItemData
        || copyingItem
        || showExpenseModal
        || ticketEditorState
        || showChecklistModal
      ),
      failed: Boolean(loadError),
    };

    const frameId = window.requestAnimationFrame(() => {
      onTourAvailabilityChange(availability);
    });

    return () => window.cancelAnimationFrame(frameId);
  }, [
    copyingItem,
    editingItemData,
    isLoading,
    loadError,
    meta,
    onTourAvailabilityChange,
    roomId,
    showChecklistModal,
    showExpenseModal,
    showCompanionPicker,
    ticketEditorState,
  ]);

  const today = existingDays.includes(journey.clock.today) ? journey.clock.today : '';
  const safeCurrentDay = existingDays.includes(currentDay) ? currentDay : (today || existingDays[0] || "Day 1");
  const currentMapPlaces = useMemo(
    () => (Array.isArray(itinerary[safeCurrentDay]) ? itinerary[safeCurrentDay] : []),
    [itinerary, safeCurrentDay],
  );
  const selectedMapPlace = currentMapPlaces.find((item) => String(item?.id) === String(selectedMapPlaceId))
    || currentMapPlaces[0]
    || null;
  const exploreOriginItem = resolveExploreOrigin({
    context: exploreContext,
    dayId: safeCurrentDay,
    places: currentMapPlaces,
  });
  const exploreOriginAvailable = Boolean(
    exploreOriginItem && isValidCoordinates(exploreOriginItem.lat, exploreOriginItem.lng),
  );
  const exploreScope = exploreOriginAvailable ? 'place' : 'map';
  const selectedMapPlaceIndex = selectedMapPlace
    ? currentMapPlaces.findIndex((item) => String(item?.id) === String(selectedMapPlace.id))
    : -1;
  const selectedMapPlaceIsDriving = isDrivingContext({
    metaTransport: meta?.transport,
    nextLegMode: selectedMapPlace?.nextLeg?.mode,
    previousLegMode: selectedMapPlaceIndex > 0 ? currentMapPlaces[selectedMapPlaceIndex - 1]?.nextLeg?.mode : null,
  });
  useEffect(() => {
    if (!selectedMapPlaceId || currentMapPlaces.some((item) => String(item?.id) === String(selectedMapPlaceId))) return;
    resetExploreState();
    setMapOverviewRequest((request) => request + 1);
    setSelectedMapPlaceId(String(currentMapPlaces[0]?.id || ''));
  }, [currentMapPlaces, resetExploreState, selectedMapPlaceId]);
  useEffect(() => {
    if (exploreContext.scope !== 'place' || exploreOriginAvailable) return;
    resetExploreState();
  }, [exploreContext.scope, exploreOriginAvailable, resetExploreState]);
  useEffect(() => {
    if (mapMode !== 'parking' || isValidCoordinates(selectedMapPlace?.lat, selectedMapPlace?.lng)) return;
    resetExploreState();
    setMapOverviewRequest((request) => request + 1);
  }, [mapMode, resetExploreState, selectedMapPlace?.lat, selectedMapPlace?.lng]);
  const mapDayCoordinateKey = useMemo(() => JSON.stringify(
    (Array.isArray(itinerary[safeCurrentDay]) ? itinerary[safeCurrentDay] : [])
      .filter((item) => isValidCoordinates(item?.lat, item?.lng))
      .map((item) => ({
        lat: Number(item.lat),
        lng: Number(item.lng),
      })),
  ), [itinerary, safeCurrentDay]);
  const mapDayHasCoordinates = mapDayCoordinateKey !== '[]';
  const mapDayCoordinatesRef = useRef([]);
  useEffect(() => {
    mapDayCoordinatesRef.current = JSON.parse(mapDayCoordinateKey);
  }, [mapDayCoordinateKey]);
  useEffect(() => {
    mapModeRef.current = mapMode;
  }, [mapMode]);
  const handleDaySwitch = useCallback((dayId, event) => {
    event?.preventDefault?.();
    event?.stopPropagation?.();
    const nextDayId = String(dayId);

    closePlaceActionMenu();
    resetExploreState();
    setMapMode('none');
    setMapOverviewRequest((request) => request + 1);
    setSelectedMapPlaceId(String((Array.isArray(itinerary[nextDayId]) ? itinerary[nextDayId][0]?.id : '') || ''));
    setCurrentDay(nextDayId);
    window.requestAnimationFrame(() => {
      document
        .getElementById(`day-card-${nextDayId}`)
        ?.scrollIntoView?.({ block: 'nearest', inline: 'nearest', behavior: 'auto' });
    });
  }, [closePlaceActionMenu, itinerary, resetExploreState]);

  useEffect(() => {
    if (isMobileViewport || activeTab !== 'plan' || journey.mode !== 'plan') return;
    document.getElementById(`day-card-${safeCurrentDay}`)?.scrollIntoView?.({ block: 'nearest', inline: 'nearest' });
  }, [activeTab, isMobileViewport, journey.mode, safeCurrentDay]);

  const mapIsVisible = !isMobileViewport || activeTab === 'map';
  useEffect(() => {
    if (!map || !mapIsVisible) return undefined;
    const coordinateInputs = mapDayCoordinatesRef.current;
    if (coordinateInputs.length === 0) return undefined;
    const cameraInteractionRevision = mapCameraInteractionRef.current;
    let idleListener = null;

    const timer = window.setTimeout(() => {
      if (mapModeRef.current !== 'none' || cameraInteractionRevision !== mapCameraInteractionRef.current) return;
      if (coordinateInputs.length === 1) {
        map.panTo(coordinateInputs[0]);
        map.setZoom(15);
      } else {
        const Bounds = window.google?.maps?.LatLngBounds;
        if (!Bounds) return;
        const bounds = new Bounds();
        coordinateInputs.forEach((position) => bounds.extend(position));
        map.fitBounds(bounds, isMobileViewport
          ? { top: 100, bottom: 220, left: 36, right: 36 }
          : { top: 60, bottom: 60, left: 40, right: 40 });
        idleListener = window.google?.maps?.event?.addListenerOnce?.(map, "idle", () => {
          if (mapModeRef.current === 'none'
            && cameraInteractionRevision === mapCameraInteractionRef.current
            && map.getZoom() > 16) map.setZoom(16);
        });
      }
    }, 150);

    return () => {
      window.clearTimeout(timer);
      idleListener?.remove?.();
    };
  }, [isMobileViewport, map, mapDayHasCoordinates, mapIsVisible, mapOverviewRequest, safeCurrentDay]);

  useEffect(() => {
    if (!meta?.destination || !meta?.startDate || existingDays.length === 0) return undefined;

    const controller = new AbortController();

    const fetchWeatherForecast = async () => {
      try {
        let latitude = Number(meta.destLat);
        let longitude = Number(meta.destLng);

        if (!isValidCoordinates(latitude, longitude)) {
          const geoRes = await fetch(
            `https://geocoding-api.open-meteo.com/v1/search?name=${encodeURIComponent(meta.destination)}&count=1&language=zh`,
            { signal: controller.signal }
          );
          if (!geoRes.ok) {
            console.warn(`Geocoding failed: ${geoRes.status}`);
            return;
          }
          const geoData = await geoRes.json();
          const geoResults = Array.isArray(geoData?.results) ? geoData.results : [];
          if (geoResults.length === 0) return;
          latitude = Number(geoResults[0]?.latitude);
          longitude = Number(geoResults[0]?.longitude);
        }

        const weatherRes = await fetch(
          `https://api.open-meteo.com/v1/forecast?latitude=${latitude}&longitude=${longitude}&daily=temperature_2m_max,temperature_2m_min,precipitation_probability_max&timezone=auto&forecast_days=16`,
          { signal: controller.signal }
        );
        if (!weatherRes.ok) {
          console.warn(`Weather failed: ${weatherRes.status}`);
          return;
        }

        const weatherData = await weatherRes.json();
        if (weatherData?.timezone && !controller.signal.aborted) {
          try { setTimeZone(new Intl.DateTimeFormat('en', { timeZone: weatherData.timezone }).resolvedOptions().timeZone); }
          catch { setTimeZone(undefined); }
        }
        const daily = weatherData && typeof weatherData === 'object'
          ? weatherData['daily']
          : null;
        if (!daily || typeof daily !== 'object') return;

        const dailyTimes = Array.isArray(daily['time']) ? daily['time'] : [];
        const dailyMinTemps = Array.isArray(daily['temperature_2m_min']) ? daily['temperature_2m_min'] : [];
        const dailyMaxTemps = Array.isArray(daily['temperature_2m_max']) ? daily['temperature_2m_max'] : [];
        const dailyRain = Array.isArray(daily['precipitation_probability_max']) ? daily['precipitation_probability_max'] : [];
        const newWeatherMap = /** @type {Record<string, {temp: string, rain: number}>} */ ({});
        const tripStart = parseDateOnlyLocal(meta.startDate);
        if (!tripStart) return;

        existingDays.forEach((dayId) => {
          const dayNumber = Number(dayId.replace('Day ', '')) || 1;
          const targetDate = new Date(tripStart);
          targetDate.setDate(targetDate.getDate() + dayNumber - 1);

          const dateIso = [
            targetDate.getFullYear(),
            String(targetDate.getMonth() + 1).padStart(2, '0'),
            String(targetDate.getDate()).padStart(2, '0'),
          ].join('-');

          const index = dailyTimes.indexOf(dateIso);
          if (index === -1) return;

          newWeatherMap[dayId] = {
            temp: `${Math.round(Number(dailyMinTemps[index]) || 0)}~${Math.round(Number(dailyMaxTemps[index]) || 0)}°C`,
            rain: Number(dailyRain[index]) || 0,
          };
        });

        setWeatherInfo(newWeatherMap);
      } catch (error) {
        if (error?.name !== 'AbortError') console.warn("Weather sync failed:", error);
      }
    };

    void fetchWeatherForecast();
    return () => controller.abort();
  }, [existingDays, meta?.destLat, meta?.destLng, meta?.destination, meta?.startDate]);

  const tripThemeColor = String(meta?.themeColor || '#1e293b');
  const t = useMemo(() => getThemeClasses(tripThemeColor), [tripThemeColor]);
  useTravelThemeTone(t.isLight);

  const handleDayThemeUpdate = (dayId) => {
    const currentTheme = meta?.dayThemes?.[dayId] || "";
    const newTheme = window.prompt(`請輸入 ${dayId} 的專屬主題名稱：\n(例如：大自然探索、極致購物日)`, currentTheme);
    if (newTheme !== null) {
      setMeta((previousMeta) => ({
        ...previousMeta,
        dayThemes: {
          ...(previousMeta?.dayThemes || {}),
          [dayId]: String(newTheme).trim(),
        },
      }));
    }
  };

  const handleColorChange = (newColor) => {
    setMeta((previousMeta) => ({ ...previousMeta, themeColor: String(newColor) }));
  };

  const openAppearanceDialog = useCallback((trigger) => {
    appearanceTriggerRef.current = trigger instanceof HTMLElement
      ? trigger
      : document.activeElement;
    setShowAppearanceDialog(true);
  }, []);

  const closeAppearanceDialog = useCallback(() => {
    setShowAppearanceDialog(false);
    window.requestAnimationFrame(() => appearanceTriggerRef.current?.focus?.());
  }, []);

  const handleBudgetChange = (member, value) => {
    const parsedValue = Number(value);
    setMeta((previousMeta) => ({
      ...previousMeta,
      memberBudgets: {
        ...(previousMeta?.memberBudgets || {}),
        [String(member)]: Number.isFinite(parsedValue) && parsedValue >= 0 ? parsedValue : 0,
      },
    }));
  };

  const handleExpenseDefaultCurrencyChange = (currency) => {
    setMeta((previousMeta) => ({ ...previousMeta, expenseCurrency: String(currency) }));
  };

  const closeTicketEditor = useCallback(() => setTicketEditorState(null), []);

  const {
    saveTicket,
    deleteTicket,
    isSavingTicket,
    deletingTicketId,
    uploadProgress,
  } = useTicketActions({
    room: { repository, tripId: roomId },
    data: { tickets, members: membersList },
    state: { setTicketsState, setSyncStatus },
    refs: { dirtyBranchesRef, lastLocalWriteAtRef, ticketMutationRef },
    feedback: { confirm, toast },
    callbacks: { closeTicketEditor },
  });


  const handleCopyTicketOrderNumber = useCallback(async (orderNumber) => {
    try {
      await copyTicketOrderNumber(orderNumber);
      toast.success({ title: '訂單編號已複製' });
      return true;
    } catch {
      toast.error({ title: '無法複製訂單編號' });
      return false;
    }
  }, [toast]);

  const openNewTicket = useCallback(() => {
    if (isSavingTicket) return;
    setTicketEditorState({ mode: 'create', ticket: null });
  }, [isSavingTicket]);

  const openTicketEditor = useCallback((ticket) => {
    if (isSavingTicket) return;
    setTicketEditorState({ mode: 'edit', ticket });
  }, [isSavingTicket]);

  const openNewExpense = useCallback(() => {
    setEditingExpense(null);
    setShowExpenseModal(true);
  }, []);

  const openExpenseEditor = useCallback((expense) => {
    setEditingExpense(expense);
    setShowExpenseModal(true);
  }, []);

  const closeExpenseEditor = useCallback(() => {
    setQuickExpense(null);
    setShowExpenseModal(false);
    setEditingExpense(null);
  }, []);

  const { saveExpense: handleSaveExpense, deleteExpense: handleDeleteExpense } = useExpenseActions({
    room: { repository, tripId: roomId },
    data: { expenses },
    state: { setExpensesState, setSyncStatus },
    refs: { dirtyBranchesRef, lastLocalWriteAtRef, expenseDeleteConfirmRef },
    feedback: { confirm, toast },
    callbacks: { closeExpenseEditor },
  });

  const handleDuplicateExpense = useCallback((duplicatedExpense) => {
    setExpenses((previousExpenses) => [
      ...(Array.isArray(previousExpenses) ? previousExpenses : []),
      duplicatedExpense,
    ]);
    closeExpenseEditor();
  }, [closeExpenseEditor, setExpenses]);

  const persistSettlementRecords = useCallback(async ({
    nextRecords,
    previousRecords,
    mutationId,
    successTitle,
  }) => {
    if (!repository?.updateSettlements || settlementMutationId) return false;
    setSettlementMutationId(mutationId);
    dirtyBranchesRef.current.settlements = true;
    lastLocalWriteAtRef.current = Date.now();
    setSyncStatus('saving');
    setSettlementsState(nextRecords);

    try {
      await repository.updateSettlements(nextRecords);
      dirtyBranchesRef.current.settlements = false;
      lastLocalWriteAtRef.current = Date.now();
      setSyncStatus('saved');
      toast.success({
        title: successTitle,
        description: '結算紀錄已保存。',
      });
      return true;
    } catch (error) {
      console.error('Sync settlements failed:', error);
      dirtyBranchesRef.current.settlements = false;
      setSettlementsState(previousRecords);
      setSyncStatus('error');
      toast.error({
        title: '無法更新轉帳狀態',
        description: '已恢復原本狀態，請檢查連線後再試一次。',
      });
      return false;
    } finally {
      setSettlementMutationId('');
    }
  }, [repository, settlementMutationId, toast]);

  const handleMarkTransferPaid = useCallback((transfer) => {
    const previousRecords = Array.isArray(settlements) ? settlements : [];
    const nextRecords = markSettlementTransferPaid({
      records: previousRecords,
      transfer,
      currency: 'TWD',
    });
    void persistSettlementRecords({
      nextRecords,
      previousRecords,
      mutationId: settlementTransferKey(transfer),
      successTitle: '已標記為已轉帳',
    });
  }, [persistSettlementRecords, settlements]);

  const handleCancelTransferPaid = useCallback((recordId) => {
    const previousRecords = Array.isArray(settlements) ? settlements : [];
    const nextRecords = cancelSettlementTransferPaid({
      records: previousRecords,
      recordId,
      currency: 'TWD',
    });
    void persistSettlementRecords({
      nextRecords,
      previousRecords,
      mutationId: String(recordId),
      successTitle: '已取消轉帳完成狀態',
    });
  }, [persistSettlementRecords, settlements]);

  const sharedChecklistStats = useMemo(() => {
    const sharedItems = checklistItems.filter(item => item.scope === 'shared');
    return {
      total: sharedItems.length,
      completed: sharedItems.filter(item => item.completed).length,
      open: sharedItems.filter(item => !item.completed).length,
    };
  }, [checklistItems]);

  const expenseStats = useMemo(() => calculateExpenseStats({
    expenses,
    settlements,
    members: membersList,
    existingDays,
    preTripId: PRE_TRIP_ID,
  }), [existingDays, expenses, membersList, settlements]);
  const settlementModel = useMemo(() => buildSettlementBalanceModel({
    expenses,
    settlements,
    members: membersList,
    preTripId: PRE_TRIP_ID,
  }), [expenses, membersList, settlements]);


  const clearOptimizationSummary = useCallback((...dayIds) => {
    const uniqueDayIds = [...new Set(dayIds.filter(Boolean).map(String))];
    if (uniqueDayIds.length === 0) return;
    setOptimizationSummaries((previous) => {
      const next = { ...previous };
      let changed = false;
      uniqueDayIds.forEach((dayId) => {
        if (next[dayId]) {
          delete next[dayId];
          changed = true;
        }
      });
      return changed ? next : previous;
    });
  }, []);

  const handleDragBeforeCapture = useCallback((before) => {
    activeDraggableIdRef.current = String(before?.draggableId || '');
    attachActiveDragTouchGuard(pendingHandleTouchIdRef.current);
    traceDnd('onBeforeCapture', { draggableId: activeDraggableIdRef.current });
  }, [attachActiveDragTouchGuard]);

  const handleDragStart = useCallback((start) => {
    activeDraggableIdRef.current = String(start?.draggableId || '');
    traceDnd('onDragStart', {
      draggableId: activeDraggableIdRef.current,
      sourceDroppableId: start?.source?.droppableId,
      sourceIndex: start?.source?.index,
    });
  }, []);

  const handleDragUpdate = useCallback(() => {
    // Intentionally a no-op. The library owns all drag-time visuals; no
    // itinerary state is read or written until onDragEnd commits a drop.
  }, []);

  // Only the current day has a mounted map. Other days wait until opened.
  const pendingRoute = pendingRoutes[safeCurrentDay];
  useEffect(() => {
    if (!pendingRoute) return undefined;
    const timeout = window.setTimeout(() => {
      setRouteCache((previous) => {
        if (previous[safeCurrentDay]?.key !== pendingRoute || !previous[safeCurrentDay].pending) return previous;
        const next = { ...previous };
        delete next[safeCurrentDay];
        return next;
      });
      toast.error({
        title: '無法取得新的移動時間',
        description: '抵達時間已保留，可在交通方式中自行設定車程。',
      });
    }, ROUTE_ESTIMATE_TIMEOUT_MS);
    return () => window.clearTimeout(timeout);
  }, [pendingRoute, safeCurrentDay, toast]);

  const handleDragEnd = useCallback((result) => {
    activeDraggableIdRef.current = '';
    detachActiveDragTouchGuard();
    dragReleaseAtRef.current = Date.now();

    const { source, destination, reason } = result;
    traceDnd('onDragEnd', {
      sourceDroppableId: source?.droppableId,
      sourceIndex: source?.index,
      destinationDroppableId: destination?.droppableId,
      destinationIndex: destination?.index,
      reason,
    });
    if (!destination) return;

    const moveResult = moveItineraryItem({
      itinerary,
      sourceDay: source.droppableId,
      destinationDay: destination.droppableId,
      sourceIndex: source.index,
      destinationIndex: destination.index,
    });

    if (moveResult.error === 'LOCKED_DAY') toast.warning({ title: '時間固定的預約不能跨日移動，請先解除固定。' });
    if (!moveResult.ok || moveResult.noop) return;

    const { nextItinerary, affectedDays } = moveResult;

    // The drop must be visible the instant the finger lifts on iOS Safari -
    // no second tap should be required. Deferring this commit to React's
    // default scheduling left a window where WebKit had already torn down
    // the drag's composited layer but had not yet been asked to paint the
    // reordered DOM, so the list visually "stuck" until the next touch
    // forced a repaint. flushSync forces the whole drop's state (itinerary
    // order, cleared summaries, pending estimates) into one
    // synchronous commit before this touchend-driven callback returns, so
    // the reordered DOM exists before the browser decides whether to paint.
    flushSync(() => {
      setBackupItin(null);
      clearOptimizationSummary(...affectedDays);
      setRouteCache((previous) => {
        const next = { ...previous };
        for (const day of affectedDays) {
          const items = nextItinerary[day];
          const key = getRouteKey(items);
          const needsEstimate = items.slice(0, -1).some((item) => (item.nextLeg?.mode || 'AUTO') === 'AUTO');
          if (key === getRouteKey(itinerary[day])) continue;
          if (needsEstimate) next[day] = { key, pending: true };
          else delete next[day];
        }
        return next;
      });
      setItinerary(nextItinerary);
    });
    traceDnd('onDragEnd:commit');
    traceDndNextFrame('onDragEnd');
  }, [clearOptimizationSummary, detachActiveDragTouchGuard, itinerary, setItinerary, toast]);

  // A map response can update estimates, never the shared schedule.
  const handleRouteCalculated = useCallback((day, durations, key) => {
    if (key !== latestRouteKeys.current[day]) return;
    setRouteCache((previous) => ({ ...previous, [day]: { key, durations } }));
  }, []);

  const openArrivalPreview = (dayId) => {
    setArrivalPreview({ dayId, items: itinerary[dayId], durations: routeDurations[dayId] });
  };

  const applyArrivalPreview = (times) => {
    const { dayId } = arrivalPreview;
    if (!sameSchedule(arrivalPreview.items, itinerary[dayId])) return;
    const items = itinerary[dayId].map((item, index) => (
      item.timeLocked || times[index] === item.time ? item : { ...item, time: times[index] }
    ));
    setItinerary({ ...itinerary, [dayId]: items });
    setBackupItin(null);
    setArrivalPreview(null);
  };

  const handleMapModeChange = useCallback((nextMode) => {
    if (nextMode === 'parking') resetExploreState();
    if (nextMode === 'none') {
      setDesktopMapFocused(false);
      setMapOverviewRequest((request) => request + 1);
    }
    setMapMode(nextMode);
  }, [resetExploreState]);

  const {
    addPlaceFromSearch: handleAddPlaceFromSearch,
    addExplorePlace: handleAddExploreToItinerary,
    isAddingPlace,
    saveEditedItem,
    deleteItineraryItem: handleDeleteItineraryItem,
  } = usePlaceActions({
    room: { repository, tripId: roomId },
    data: {
      itinerary,
      currentDay: safeCurrentDay,
      meta,
      editingItemData,
      exploreOriginItem,
      routeDurations,
    },
    state: {
      setItinerary,
      setItineraryState,
      setEditingItemData,
      setBackupItin,
      setSyncStatus,
    },
    refs: {
      dirtyBranchesRef,
      lastLocalWriteAtRef,
      placeDeleteConfirmRef,
    },
    feedback: {
      confirm,
      toast,
    },
    callbacks: {
      clearOptimizationSummary,
      resetExploreState,
      setActiveTab,
    },
  });

  const planner = usePlacePlanner({
    pendingPlaces, meta, itinerary, currentDay: safeCurrentDay, accountUid: authLoading ? '' : accountUser?.uid,
    local: isExampleTrip, isOnline, repository, confirm, toast, t,
    dirtyBranchesRef, lastLocalWriteAtRef, setSyncStatus, setBackupItin, clearOptimizationSummary,
    handleDaySwitch, setActiveTab,
  });

  const persistSelectedParkingPlan = useCallback(async (facility) => {
    if (!repository || !selectedMapPlace) return false;
    const parkingPlan = sanitizeParkingPlan(facility);
    const nextItinerary = updatePlaceParkingPlan(
      itinerary,
      safeCurrentDay,
      selectedMapPlace.id,
      parkingPlan,
    );
    try {
      setSyncStatus('saving');
      lastLocalWriteAtRef.current = Date.now();
      await repository.updateItinerary(nextItinerary, { days: { [safeCurrentDay]: nextItinerary[safeCurrentDay] }, itinerary, meta });
      lastLocalWriteAtRef.current = Date.now();
      setItineraryState(current => current === itinerary ? nextItinerary : current);
      setSyncStatus('saved');
      handleMapModeChange('none');
      toast.success({ title: '已共享停車場', description: '所有共編者會透過旅程同步收到此選擇。' });
      return true;
    } catch (error) {
      console.error('Save parking plan failed:', error);
      setSyncStatus('error');
      toast.error({ title: '無法儲存停車場', description: '原行程未受影響，請稍後再試。' });
      return false;
    }
  }, [handleMapModeChange, itinerary, meta, repository, safeCurrentDay, selectedMapPlace, toast]);

  const removeSelectedParkingPlan = useCallback(async () => {
    if (!repository || !selectedMapPlace?.parkingPlan) return false;
    const nextItinerary = updatePlaceParkingPlan(itinerary, safeCurrentDay, selectedMapPlace.id, null);
    try {
      setSyncStatus('saving');
      lastLocalWriteAtRef.current = Date.now();
      await repository.updateItinerary(nextItinerary, { days: { [safeCurrentDay]: nextItinerary[safeCurrentDay] }, itinerary, meta });
      lastLocalWriteAtRef.current = Date.now();
      setItineraryState(current => current === itinerary ? nextItinerary : current);
      setSyncStatus('saved');
      return true;
    } catch (error) {
      console.error('Remove parking plan failed:', error);
      setSyncStatus('error');
      toast.error({ title: '無法移除停車場', description: '景點與其他資料均未變更。' });
      return false;
    }
  }, [itinerary, meta, repository, safeCurrentDay, selectedMapPlace, toast]);

  const handleCopyItem = (targetDay, item) => {
    clearOptimizationSummary(targetDay);
    setItinerary(prev => {
      const dayList = [...(prev[String(targetDay)] || [])];
      const newItem = {
        ...item,
        id: generateId(),
        time: "",
        timeLocked: false,
        resources: Array.isArray(item.resources)
          ? item.resources
              .filter((resource) => !isPdfPlaceResource(resource) && !resource?.storagePath)
              .map((resource) => ({ ...resource, id: generateId() }))
          : [],
        placePhoto: null,
      };
      dayList.push(newItem);
      return { ...prev, [String(targetDay)]: dayList };
    });
    setCopyingItem(null);
    alert(`✅ 已將「${item.customName || item.name}」複製到 ${targetDay}！`);
  };

  const commitChecklistPatch = useCallback((patch) => {
    if (!repository || !roomId || !patch || Object.keys(patch).length === 0) return;

    const version = checklistWriteVersionRef.current + 1;
    checklistWriteVersionRef.current = version;
    lastLocalWriteAtRef.current = Date.now();
    setSyncStatus('saving');

    void repository.updateChecklist(patch)
      .then(() => {
        if (checklistWriteVersionRef.current === version) {
          lastLocalWriteAtRef.current = Date.now();
          setSyncStatus('saved');
        }
      })
      .catch((error) => {
        console.error('Sync checklist failed:', error);
        if (checklistWriteVersionRef.current === version) setSyncStatus('error');
        alert('行前清單保存失敗，請稍後再試。');
      });
  }, [repository, roomId]);


  const handleCreateChecklistItem = useCallback((draft) => {
    const now = Date.now();
    const item = {
      id: generateId(),
      text: String(draft?.text || '').trim().slice(0, 200),
      scope: draft?.scope === 'personal' ? 'personal' : 'shared',
      owner: String(draft?.owner || ''),
      assignee: String(draft?.assignee || '所有人'),
      category: String(draft?.category || 'todo'),
      important: Boolean(draft?.important),
      completed: false,
      completedAt: null,
      completedBy: '',
      createdAt: now,
      updatedAt: now,
    };
    if (!item.text) return;

    setChecklistItemsState(previousItems => [...previousItems, item]);
    commitChecklistPatch({ [item.id]: item });
  }, [commitChecklistPatch]);

  const handleUpdateChecklistItem = useCallback((nextItem) => {
    if (!nextItem?.id) return;
    const item = {
      ...nextItem,
      id: String(nextItem.id),
      text: String(nextItem.text || '').trim().slice(0, 200),
      updatedAt: Date.now(),
    };
    if (!item.text) return;

    setChecklistItemsState(previousItems => {
      const exists = previousItems.some(candidate => candidate.id === item.id);
      return exists
        ? previousItems.map(candidate => candidate.id === item.id ? item : candidate)
        : [...previousItems, item];
    });
    commitChecklistPatch({ [item.id]: item });
  }, [commitChecklistPatch]);

  const handleDeleteChecklistItem = useCallback((itemId) => {
    const safeId = String(itemId || '');
    if (!safeId) return;
    setChecklistItemsState(previousItems => previousItems.filter(item => item.id !== safeId));
    commitChecklistPatch({ [safeId]: null });
  }, [commitChecklistPatch]);

  const handleBulkCreateChecklistItems = useCallback((drafts) => {
    const safeDrafts = Array.isArray(drafts) ? drafts : [];
    const now = Date.now();
    const newItems = safeDrafts
      .map((draft, index) => ({
        id: generateId(),
        text: String(draft?.text || '').trim().slice(0, 200),
        scope: draft?.scope === 'personal' ? 'personal' : 'shared',
        owner: String(draft?.owner || ''),
        assignee: String(draft?.assignee || '所有人'),
        category: String(draft?.category || 'todo'),
        important: Boolean(draft?.important),
        completed: false,
        completedAt: null,
        completedBy: '',
        createdAt: now + index,
        updatedAt: now + index,
      }))
      .filter(item => item.text);

    if (newItems.length === 0) return;
    setChecklistItemsState(previousItems => [...previousItems, ...newItems]);
    commitChecklistPatch(Object.fromEntries(newItems.map(item => [item.id, item])));
  }, [commitChecklistPatch]);

  const handleClearCompletedChecklistItems = useCallback((scope, owner) => {
    const idsToDelete = checklistItems
      .filter(item => item.completed)
      .filter(item => scope === 'shared'
        ? item.scope === 'shared'
        : item.scope === 'personal' && String(item.owner || '') === String(owner || ''))
      .map(item => item.id);

    if (idsToDelete.length === 0) return;
    const idSet = new Set(idsToDelete);
    setChecklistItemsState(previousItems => previousItems.filter(item => !idSet.has(item.id)));
    commitChecklistPatch(Object.fromEntries(idsToDelete.map(itemId => [itemId, null])));
  }, [checklistItems, commitChecklistPatch]);

  const resolveAttachmentUrl = useCallback(async (attachment) => {
    if (attachment?.storagePath) {
      if (!repository) throw new Error('Trip repository is not available.');
      return repository.readAttachment(attachment);
    }
    return String(attachment?.url || '');
  }, [repository]);

  const openAttachmentDocument = useCallback(async (attachment, ticketRequest = null) => {
    const pendingWindow = attachment?.storagePath
      ? window.open('about:blank', '_blank')
      : null;
    if (pendingWindow) pendingWindow.opener = null;
    if (ticketRequest) ticketRequest.popup = pendingWindow;
    try {
      const url = await resolveAttachmentUrl(attachment);
      if (ticketRequest && ticketOpenRequestRef.current !== ticketRequest) return;
      if (ticketRequest && pendingWindow?.closed) return;
      if (!url) throw new Error('Attachment URL is unavailable.');
      if (pendingWindow) {
        pendingWindow.location.replace(url);
      } else if (attachment?.storagePath) {
        const anchor = document.createElement('a');
        anchor.href = url;
        anchor.target = '_blank';
        anchor.rel = 'noopener noreferrer';
        anchor.click();
      } else {
        openExternalUrl(url);
      }
    } catch (error) {
      pendingWindow?.close();
      if (ticketRequest && ticketOpenRequestRef.current !== ticketRequest) return;
      console.error('Open protected attachment failed:', error);
      toast.error({
        title: '無法開啟附件',
        description: '請確認網路連線與旅程權限後再試。',
      });
    }
  }, [resolveAttachmentUrl, toast]);

  const handleOpenTicketAttachment = useCallback(async (ticket) => {
    if (ticketOpenRequestRef.current?.ticketId === ticket.id) return;
    cancelTicketOpen();
    const request = { ticketId: ticket.id, popup: null };
    ticketOpenRequestRef.current = request;
    ticketReturnFocusRef.current = document.activeElement;
    setOpeningTicketId(ticket.id);
    try {
      if (ticket?.attachmentKind === 'pdf') {
        await openAttachmentDocument(ticket, request);
        return;
      }
      const url = await resolveAttachmentUrl(ticket);
      if (ticketOpenRequestRef.current !== request) return;
      if (!url) throw new Error('Attachment URL is unavailable.');
      setFullscreenTicket({ ...ticket, url });
    } catch (error) {
      if (ticketOpenRequestRef.current !== request) return;
      console.error('Open protected ticket failed:', error);
      toast.error({
        title: '無法開啟票券',
        description: '請確認網路連線與旅程權限後再試。',
      });
    } finally {
      if (ticketOpenRequestRef.current === request) {
        ticketOpenRequestRef.current = null;
        setOpeningTicketId('');
      }
    }
  }, [cancelTicketOpen, openAttachmentDocument, resolveAttachmentUrl, toast]);

  const handleShareLink = useCallback((trigger) => {
    if (!capabilities.sharing) {
      alert(CLOUD_FEATURE_UNAVAILABLE_MESSAGE);
      return;
    }
    if (tripAccessRole !== 'owner') {
      alert(tripAccessRole === 'editor'
        ? '只有旅程擁有者可以邀請或管理成員。'
        : '正在確認旅程權限，請稍後再試。');
      return;
    }
    onOpenSharing?.(trigger instanceof HTMLElement ? trigger : trigger?.currentTarget);
  }, [capabilities.sharing, onOpenSharing, tripAccessRole]);

  const tripSettingsActions = useMemo(() => ([
    ...(!capabilities.sharing || tripAccessRole === 'owner' ? [{
      id: 'share',
      label: '分享共編',
      icon: '🔗',
      onSelect: handleShareLink,
    }] : []),
    {
      id: 'checklist',
      label: '共用清單',
      icon: '✅',
      onSelect: () => setShowChecklistModal(true),
    },
    {
      id: 'export',
      label: '匯出行程',
      icon: '🖨️',
      onSelect: () => setShowExportModal(true),
    },
    {
      id: 'companion',
      label: companion.member ? `本趟旅伴：${companion.member} · 更正旅伴` : '選擇本趟旅伴',
      onSelect: requestCompanion,
    },
  ]), [capabilities.sharing, handleShareLink, tripAccessRole, companion.member, requestCompanion]);

  const focusMapOnPlace = useCallback((item) => {
    if (!map || !isValidCoordinates(item?.lat, item?.lng)) return;
    mapCameraInteractionRef.current += 1;
    const position = { lat: Number(item.lat), lng: Number(item.lng) };
    setDesktopMapFocused(true);
    const currentZoom = Number(map.getZoom?.());
    const zoom = Number.isFinite(currentZoom) ? Math.max(16, currentZoom) : 16;
    const reducedMotion = window.matchMedia?.('(prefers-reduced-motion: reduce)').matches;
    if (reducedMotion && map.moveCamera) {
      map.moveCamera({ center: position, zoom });
      return;
    }
    map.panTo(position);
    if (!Number.isFinite(currentZoom) || currentZoom < 16) map.setZoom(16);
  }, [map]);

  useEffect(() => {
    if (activeTab !== 'map' || !map || !pendingMapFocusRef.current) return;
    const request = pendingMapFocusRef.current;
    if (String(request.dayId) !== String(safeCurrentDay)) return;
    pendingMapFocusRef.current = null;
    focusMapOnPlace(request.item);
  }, [activeTab, focusMapOnPlace, map, safeCurrentDay]);

  const openGlobalExplore = () => {
    resetExploreState();
    setMapMode('explore');
  };

  const openPlaceExplore = (item = selectedMapPlace, dayId = safeCurrentDay) => {
    if (!item || !isValidCoordinates(item?.lat, item?.lng)) return;
    const nextDayId = String(dayId || safeCurrentDay);
    clearExploreResults({ clearQuery: true });
    setExploreContext({ scope: 'place', dayId: nextDayId, placeId: String(item.id || '') });
    setSelectedMapPlaceId(String(item.id || ''));
    setMapMode('explore');
    if (nextDayId !== String(safeCurrentDay)) setCurrentDay(nextDayId);
    if (activeTab === 'map' && nextDayId === String(safeCurrentDay)) focusMapOnPlace(item);
    else {
      pendingMapFocusRef.current = { item, dayId: nextDayId };
      mapCameraInteractionRef.current += 1;
      setActiveTab('map');
    }
  };

  const handleExploreScopeChange = (nextScope) => {
    if (nextScope === 'place') {
      openPlaceExplore(selectedMapPlace);
      return;
    }
    clearExploreResults({ clearQuery: true });
    setExploreContext({ scope: 'map' });
    setMapMode('explore');
  };

  const closeExplore = () => {
    resetExploreState();
    setMapMode('none');
    setMapOverviewRequest((request) => request + 1);
  };

  const handleTabSelect = (nextTab) => {
    if (nextTab === activeTab) return;
    if (nextTab === 'map') {
      resetExploreState();
      setMapOverviewRequest((request) => request + 1);
    } else if (activeTab === 'map') resetExploreState();
    setActiveTab(nextTab);
  };

  const handleExploreQueryChange = (value) => {
    if (exploreSearchStatus !== 'idle' || exploreResults.length > 0 || selectedExploreItem) {
      clearExploreResults();
    }
    setExploreQuery(value);
  };

  const handleExploreSearch = (customQuery = null) => {
    const q = typeof customQuery === 'string' ? customQuery : String(exploreQuery);
    if (!q.trim() || !placesLib || !map) return;
    const origin = exploreScope === 'place' && isValidCoordinates(exploreOriginItem?.lat, exploreOriginItem?.lng)
      ? exploreOriginItem
      : null;
    if (exploreScope === 'place' && !origin) return;
    const request = createExploreSearchRequest({
      query: q,
      scope: exploreScope,
      origin,
      bounds: map.getBounds?.(),
      center: map.getCenter?.(),
    });
    if (!request) {
      setExploreSearchStatus('error');
      return;
    }
    const requestId = exploreRequestIdRef.current + 1;
    exploreRequestIdRef.current = requestId;
    setSelectedExploreItem(null);
    setDetailedPlace(null);
    setExploreResults([]);
    setExploreSearchStatus('searching');
    setMapMode('explore');

    if (typeof customQuery === 'string') setExploreQuery(customQuery);

    const finishExploreSearch = (results, status) => {
      if (requestId !== exploreRequestIdRef.current) return;
      const usableResults = Array.isArray(results)
        ? results.filter((result) => result?.geometry?.location)
        : [];
      if (status === window.google.maps.places.PlacesServiceStatus.OK && usableResults.length > 0) {
        setExploreResults(usableResults); setSelectedExploreItem(null);
        setExploreSearchStatus('ready');
        const firstLocation = usableResults[0].geometry.location;
        if (!origin && firstLocation) { map.panTo(firstLocation); map.setZoom(15); }
      } else {
        setExploreResults([]);
        setExploreSearchStatus(
          status === window.google.maps.places.PlacesServiceStatus.ZERO_RESULTS
          || (status === window.google.maps.places.PlacesServiceStatus.OK && usableResults.length === 0)
            ? 'empty'
            : 'error',
        );
      }
    };

    try {
      // noinspection JSDeprecatedSymbols -- 相容目前已啟用的 Google Maps API；新版 Places 遷移需另行驗證金鑰。
      const service = new placesLib.PlacesService(map);
      service.textSearch(request, finishExploreSearch);
    } catch {
      if (requestId !== exploreRequestIdRef.current) return;
      setExploreResults([]);
      setExploreSearchStatus('error');
    }
  };

  const handleSearchNearby = (item, dayId = safeCurrentDay) => {
    openPlaceExplore(item, dayId);
  };

  const cancelExploreDetails = () => {
    detailsRequestIdRef.current += 1;
    setIsFetchingDetails(false);
    setExploreDetailsError('');
    setDetailedPlace(null);
  };

  const selectExploreResult = (place) => {
    cancelExploreDetails();
    setSelectedExploreItem(place);
    if (!map || !place?.geometry?.location) return;
    map.panTo(place.geometry.location);
    const currentZoom = Number(map.getZoom?.());
    if (!Number.isFinite(currentZoom) || currentZoom < 16) map.setZoom(16);
  };

  const returnToExploreResults = () => {
    const selectedPlaceId = String(selectedExploreItem?.place_id || '');
    cancelExploreDetails();
    setSelectedExploreItem(null);
    window.requestAnimationFrame(() => {
      const result = [...document.querySelectorAll('[data-testid="map-explore-result"]')]
        .find((element) => String(element.dataset.placeId || '') === selectedPlaceId);
      result?.focus?.();
    });
  };

  const handleOptimizeRoute = async (dayId, selection) => {
    if (isOptimizing) return;
    const originalDay = itinerary[dayId] || [];
    if (!selection && (originalDay.length > 4 || segmentIssue(originalDay))) {
      setRouteDay(dayId);
      return;
    }
    const { start, end } = selection || { start: 0, end: originalDay.length - 1 };
    const items = originalDay.slice(start, end + 1);
    const issue = segmentIssue(items);
    if (issue) {
      toast.warning({ title: issue });
      return;
    }
    setRouteDay('');
    if (!routesLib?.Route) {
      alert("地圖引擎載入中，請稍候...");
      return;
    }

    setIsOptimizing(true);
    setOptimizationPreview(null);

    try {
      const { currentRoute, optimizedRoute, order } = await computeDrivingRouteOptimization(
        routesLib.Route,
        items,
      );
      if (currentRoute?.legs?.length !== items.length - 1 || optimizedRoute?.legs?.length !== items.length - 1) {
        console.warn("Google Maps did not return a usable route for optimization.");
        alert("找不到可用的路線，請確認所有景點都能以汽車抵達。");
        return;
      }

      const originalItems = items;
      const middleItems = order.map((index) => originalItems[index + 1]);
      const durations = optimizedRoute.legs.map((leg) => ({ mode: 'AUTO', value: getRouteLegMinutes(leg) }));
      const optimizedItems = [
        originalItems[0],
        ...middleItems,
        originalItems[originalItems.length - 1],
      ].map((item, index) => durations[index]
        ? { ...item, nextLeg: { mode: 'AUTO', mins: durations[index].value } }
        : item);
      // Keep the time at the boundary with a following unselected leg.
      const kept = end < originalDay.length - 1 ? new Set([items.length - 1]) : new Set();
      const schedule = previewArrivalTimes(optimizedItems, durations, 0, kept);

      const before = getRouteTotals(currentRoute);
      const after = getRouteTotals(optimizedRoute);
      const savedMinutes = Math.max(0, before.minutes - after.minutes);
      const savedMeters = before.meters - after.meters;
      const savedPercent = before.minutes > 0 ? (savedMinutes / before.minutes) * 100 : 0;
      const movedCount = optimizedItems.reduce((count, item, index) => (
        originalItems[index]?.id === item.id ? count : count + 1
      ), 0);
      const warnings = [];

      const reservationCount = originalItems.filter((item) => (
        Array.isArray(item.tags) && item.tags.includes('需預約')
      )).length;
      if (reservationCount > 0) {
        warnings.push(`有 ${reservationCount} 個景點需要預約，請確認新順序能趕上訂位或入場時段。`);
      }
      if (savedMinutes < 5) {
        warnings.push('預估節省不到 5 分鐘，實際路況變動可能大於這個差距。');
      }

      const assessment = getOptimizationAssessment({ savedMinutes, savedMeters, savedPercent, movedCount });
      setOptimizationPreview({
        dayId,
        dayTitle: getDayDisplay(dayId, meta.startDate).title,
        originalDay,
        start,
        durations,
        originalItems,
        optimizedItems,
        schedule,
        before,
        after,
        savedMinutes,
        savedMeters,
        savedPercent,
        movedCount,
        assessment,
        warnings,
      });
    } catch (error) {
      console.error("Optimize route failed:", error);
      alert("智慧排路線失敗。請確認所有景點皆可透過車輛到達，或稍後再試。");
    } finally {
      setIsOptimizing(false);
    }
  };

  const applyOptimizationPreview = (previewItems) => {
    if (!optimizationPreview) return;
    const {
      dayId,
      originalDay,
      start,
      savedMinutes,
      savedMeters,
      savedPercent,
      movedCount,
    } = optimizationPreview;

    if (movedCount <= 0 || (savedMinutes <= 0 && savedMeters <= 300)) {
      setOptimizationPreview(null);
      return;
    }

    const proposed = [...originalDay];
    proposed.splice(start, previewItems.length, ...previewItems);
    const applied = applyRouteToCurrentItems(itinerary[dayId], originalDay, proposed);
    if (!applied) {
      setOptimizationPreview(null);
      toast.warning({ title: '行程已變更，請重新分析路線。' });
      return;
    }
    setBackupItin({ dayId, items: originalDay, applied });
    setItinerary((previousItinerary) => ({
      ...previousItinerary,
      [dayId]: applied,
    }));
    setOptimizationSummaries((previous) => ({
      ...previous,
      [dayId]: {
        savedMinutes,
        savedMeters,
        savedPercent,
        movedCount,
      },
    }));
    setCurrentDay(dayId);
    setOptimizationPreview(null);
  };

  const handleUndoOptimize = (dayId) => {
    if (!backupItin || backupItin.dayId !== dayId) return;
    const restored = applyRouteToCurrentItems(itinerary[dayId], backupItin.applied, backupItin.items);
    clearOptimizationSummary(dayId);
    setBackupItin(null);
    if (!restored) {
      toast.warning({ title: '行程已變更，已保留最新安排。' });
      return;
    }
    setItinerary((previous) => ({ ...previous, [dayId]: restored }));
  };

  const handleExportDayImage = async (dayId) => {
    if (isExporting) return;
    setIsExporting(true);

    try {
      const targetElement = document.getElementById(`day-card-${dayId}`);
      if (!targetElement) {
        alert("找不到行程區塊，請確認畫面是否已完全載入！");
        return;
      }

      const capture = html2canvas;
      const canvas = await capture(targetElement, {
        scale: 2,
        useCORS: true,
        allowTaint: false,
        backgroundColor: tripThemeColor,
        onclone: (clonedDoc, clonedElement) => {
          clonedElement.querySelectorAll('.export-hide').forEach((element) => {
            if (element instanceof HTMLElement) element.style.display = 'none';
          });
          if (clonedElement instanceof HTMLElement) {
            clonedElement.style.maxHeight = 'none';
            clonedElement.style.height = 'auto';
            clonedElement.style.overflow = 'visible';
          }
          const scrollArea = clonedElement.querySelector('.overflow-y-auto');
          if (scrollArea instanceof HTMLElement) {
            scrollArea.style.maxHeight = 'none';
            scrollArea.style.height = 'auto';
            scrollArea.style.overflow = 'visible';
          }
        }
      });

      const imgData = canvas.toDataURL('image/jpeg', 0.9);
      const link = document.createElement('a');
      link.download = `${meta?.title || '旅程'}_${dayId}_行程表.jpg`;
      link.href = imgData;
      link.click();

    } catch (err) {
      console.error("📸 截圖引擎詳細錯誤:", err);
      alert(`匯出圖片失敗！\n錯誤原因: ${err.message || '未知錯誤'}`);
    } finally {
      setIsExporting(false);
    }
  };


  const escapeExportHtml = (value) => String(value ?? "")
    .replaceAll("&", "&amp;")
    .replaceAll("<", "&lt;")
    .replaceAll(">", "&gt;")
    .replaceAll('"', "&quot;")
    .replaceAll("'", "&#039;");

  const formatExportDate = (dateValue) => {
    const date = parseDateOnlyLocal(dateValue);
    if (!date) return String(dateValue || "");
    return `${date.getFullYear()}/${String(date.getMonth() + 1).padStart(2, "0")}/${String(date.getDate()).padStart(2, "0")}`;
  };

  const buildFullItineraryHtml = (options, returnUrl) => {
    const includeNotes = Boolean(options?.includeNotes);
    const includeAddresses = Boolean(options?.includeAddresses);
    const includeWeather = Boolean(options?.includeWeather);
    const compact = options?.layout === "compact";
    const orderedDays = sortDayIds(existingDays);
    const totalStops = orderedDays.reduce((sum, dayId) => sum + (Array.isArray(itinerary[dayId]) ? itinerary[dayId].length : 0), 0);
    const createdAt = new Intl.DateTimeFormat("zh-TW", {
      year: "numeric", month: "2-digit", day: "2-digit", hour: "2-digit", minute: "2-digit"
    }).format(new Date());

    const daySections = orderedDays.map((dayId, dayIndex) => {
      const dayItems = Array.isArray(itinerary[dayId]) ? itinerary[dayId] : [];
      const { title, dateStr } = getDayDisplay(dayId, meta.startDate);
      const dayTheme = meta.dayThemes?.[dayId] || "";
      const weather = weatherInfo[dayId];
      const itemRows = dayItems.length > 0
        ? dayItems.map((item, itemIndex) => {
          const name = escapeExportHtml(item.customName || item.name || "未命名景點");
          const originalName = item.customName ? `<span class="original-name">${escapeExportHtml(item.name)}</span>` : "";
          const tags = (Array.isArray(item.tags) ? item.tags : [])
            .map((tag) => `<span class="tag">${escapeExportHtml(tag)}</span>`).join("");
          const stay = item.stayTime !== undefined ? formatStayTime(item.stayTime) : "";
          const nextLeg = item.nextLeg?.mins
            ? `<span class="leg">下一站約 ${Math.max(0, Number(item.nextLeg.mins) || 0)} 分鐘</span>`
            : "";
          const address = includeAddresses && item.address
            ? `<div class="detail-line">📍 ${escapeExportHtml(item.address)}</div>` : "";
          const memo = includeNotes && item.memo
            ? `<div class="memo">${escapeExportHtml(item.memo).replaceAll("\n", "<br>")}</div>` : "";
          return `
            <article class="stop ${compact ? "compact" : ""}">
              <div class="stop-index">${itemIndex + 1}</div>
              <div class="stop-time">${escapeExportHtml(item.time || "--:--")}</div>
              <div class="stop-main">
                <div class="stop-heading"><strong>${name}</strong>${originalName}</div>
                <div class="stop-meta">${stay ? `<span>⏱ ${escapeExportHtml(stay)}</span>` : ""}${nextLeg}${tags}</div>
                ${address}${memo}
              </div>
            </article>`;
        }).join("")
        : `<div class="empty-day">這一天尚未安排景點</div>`;

      return `
        <section class="day-section ${dayIndex > 0 ? "page-break" : ""}">
          <header class="day-header">
            <div>
              <div class="day-kicker">DAY ${dayIndex + 1}</div>
              <h2>${escapeExportHtml(title)}${dayTheme ? ` · ${escapeExportHtml(dayTheme)}` : ""}</h2>
              <p>${escapeExportHtml(dateStr)}</p>
            </div>
            ${includeWeather && weather ? `<div class="weather">🌡 ${escapeExportHtml(weather.temp)}<br>🌧 ${escapeExportHtml(weather.rain)}%</div>` : ""}
          </header>
          <div class="timeline">${itemRows}</div>
        </section>`;
    }).join("");

    const exportAccent = /^#[0-9a-f]{6}$/i.test(String(tripThemeColor))
      ? String(tripThemeColor)
      : '#3b82f6';

    return `<!doctype html>
<html lang="zh-Hant">
<head>
<meta charset="utf-8">
<meta name="viewport" content="width=device-width, initial-scale=1">
<title>${escapeExportHtml(meta.title || "旅程")}－完整行程</title>
<style>
  * { box-sizing:border-box; }
  body { margin:0; color:#172033; background:#e8edf5; font-family:-apple-system,BlinkMacSystemFont,"Segoe UI","Noto Sans TC","Microsoft JhengHei",sans-serif; }
  .document { width:min(900px, calc(100% - 24px)); margin:24px auto; background:#ffffff; box-shadow:0 18px 60px rgba(15,23,42,.16); }
  .cover { min-height:440px; padding:54px; position:relative; overflow:hidden; color:white; background:linear-gradient(135deg, ${exportAccent}, #2563eb 62%, #14b8a6); }
  .cover:after { content:""; position:absolute; width:360px; height:360px; border-radius:50%; right:-110px; top:-120px; background:rgba(255,255,255,.13); }
  .cover-label { font-size:13px; font-weight:800; letter-spacing:.2em; opacity:.82; }
  .cover h1 { font-size:42px; line-height:1.15; margin:54px 0 12px; max-width:650px; }
  .destination { font-size:21px; font-weight:700; margin:0 0 34px; opacity:.94; }
  .cover-meta { display:grid; grid-template-columns:repeat(2,minmax(0,1fr)); gap:14px; max-width:630px; }
  .cover-card { border:1px solid rgba(255,255,255,.25); background:rgba(255,255,255,.13); border-radius:18px; padding:16px 18px; backdrop-filter:blur(8px); }
  .cover-card small { display:block; opacity:.75; margin-bottom:5px; }
  .cover-card strong { font-size:15px; }
  .summary { display:grid; grid-template-columns:repeat(3,1fr); gap:14px; padding:28px 42px; border-bottom:1px solid #dbe3ef; background:#f6f8fc; }
  .summary div { background:white; border:1px solid #dbe3ef; border-radius:16px; padding:15px; text-align:center; }
  .summary strong { display:block; font-size:23px; color:${exportAccent}; }
  .summary span { font-size:12px; color:#64748b; }
  .day-section { padding:38px 42px 44px; }
  .day-header { display:flex; justify-content:space-between; gap:20px; align-items:flex-start; padding-bottom:18px; margin-bottom:20px; border-bottom:3px solid ${exportAccent}; }
  .day-kicker { color:${exportAccent}; font-size:11px; letter-spacing:.18em; font-weight:900; }
  .day-header h2 { font-size:25px; margin:4px 0 5px; }
  .day-header p { margin:0; color:#64748b; font-size:13px; }
  .weather { text-align:right; padding:9px 12px; border-radius:14px; background:#f6f8fc; color:#334155; font-size:12px; line-height:1.7; white-space:nowrap; }
  .timeline { position:relative; }
  .timeline:before { content:""; position:absolute; left:17px; top:19px; bottom:19px; width:2px; background:#dbe3ef; }
  .stop { position:relative; display:grid; grid-template-columns:36px 60px 1fr; gap:12px; margin:0 0 13px; break-inside:avoid; page-break-inside:avoid; }
  .stop-index { z-index:1; width:34px; height:34px; border-radius:50%; display:flex; align-items:center; justify-content:center; background:${exportAccent}; color:white; font-size:12px; font-weight:900; box-shadow:0 4px 12px rgba(15,23,42,.15); }
  .stop-time { padding-top:8px; color:${exportAccent}; font-weight:900; font-size:12px; }
  .stop-main { border:1px solid #dbe3ef; border-radius:16px; padding:14px 16px; background:white; }
  .stop.compact .stop-main { padding:10px 13px; }
  .stop-heading { font-size:15px; line-height:1.4; }
  .original-name { display:block; color:#64748b; font-size:10px; font-weight:500; margin-top:2px; }
  .stop-meta { display:flex; flex-wrap:wrap; gap:7px; margin-top:7px; color:#64748b; font-size:10px; }
  .tag, .leg { border-radius:999px; padding:3px 7px; background:#f6f8fc; border:1px solid #dbe3ef; }
  .detail-line { margin-top:9px; color:#475569; font-size:10px; }
  .memo { margin-top:10px; padding:9px 11px; border-left:3px solid ${exportAccent}; background:#f6f8fc; border-radius:0 9px 9px 0; color:#334155; font-size:11px; line-height:1.55; }
  .empty-day { padding:26px; text-align:center; border:1px dashed #dbe3ef; border-radius:16px; color:#64748b; }
  .footer-note { padding:20px 42px 34px; color:#64748b; font-size:10px; text-align:center; border-top:1px solid #dbe3ef; }
  .no-print { display:flex; align-items:center; justify-content:space-between; gap:14px; padding:12px max(14px,env(safe-area-inset-left)); text-align:center; background:#0f172a; color:white; position:sticky; top:0; z-index:2; }
  .no-print a, .no-print button { min-height:44px; display:inline-flex; align-items:center; justify-content:center; border:0; background:#2563eb; color:white; padding:9px 16px; border-radius:10px; font-weight:800; cursor:pointer; text-decoration:none; white-space:nowrap; }
  .preview-heading { display:grid; gap:2px; }
  .preview-heading span { color:#cbd5e1; font-size:11px; font-weight:600; }
  @media print {
    @page { size:A4; margin:12mm; }
    body { background:white; -webkit-print-color-adjust:exact; print-color-adjust:exact; }
    .document { width:100%; margin:0; box-shadow:none; }
    .no-print { display:none !important; }
    .cover { min-height:250mm; page-break-after:always; }
    .page-break { page-break-before:always; break-before:page; }
    .day-section { padding:4mm 2mm; }
    .summary { padding:8mm 2mm; }
  }
  @media (max-width:600px) {
    .no-print { align-items:stretch; flex-wrap:wrap; }
    .preview-heading { order:-1; width:100%; }
    .no-print a, .no-print button { flex:1; }
    .cover { padding:34px 26px; min-height:410px; }
    .cover h1 { font-size:32px; margin-top:40px; }
    .cover-meta { grid-template-columns:1fr; }
    .summary { padding:20px; gap:8px; }
    .day-section { padding:28px 20px; }
    .stop { grid-template-columns:34px 49px 1fr; gap:8px; }
  }
</style>
</head>
<body>
  ${buildPrintPreviewToolbar(returnUrl)}
  <main class="document">
    <section class="cover">
      <div class="cover-label">SMART TRAVEL ITINERARY</div>
      <h1>${escapeExportHtml(meta.title || "未命名旅程")}</h1>
      <p class="destination">📍 ${escapeExportHtml(meta.destination || "未設定目的地")}</p>
      <div class="cover-meta">
        <div class="cover-card"><small>旅行日期</small><strong>${escapeExportHtml(formatExportDate(meta.startDate))}－${escapeExportHtml(formatExportDate(meta.endDate))}</strong></div>
        <div class="cover-card"><small>同行成員</small><strong>${escapeExportHtml(membersList.join("、") || "自己")}</strong></div>
        <div class="cover-card"><small>主要交通</small><strong>${escapeExportHtml(meta.transport || "未設定")}</strong></div>
        <div class="cover-card"><small>文件產生時間</small><strong>${escapeExportHtml(createdAt)}</strong></div>
      </div>
    </section>
    <section class="summary">
      <div><strong>${orderedDays.length}</strong><span>行程天數</span></div>
      <div><strong>${totalStops}</strong><span>安排景點</span></div>
      <div><strong>${sharedChecklistStats.completed}/${sharedChecklistStats.total}</strong><span>行前清單</span></div>
    </section>
    ${daySections}
    <footer class="footer-note">由 ${escapeExportHtml(meta.title || "智能旅行 App")} 匯出 · 為避免隱私外洩，本文件不包含記帳明細與票券附件。</footer>
  </main>
</body>
</html>`;
  };

  const handleExportFullItinerary = (options) => {
    const returnUrl = window.location.href;
    const previewWindow = window.open("", "_blank");
    if (!previewWindow) {
      alert("瀏覽器阻擋了匯出視窗，請允許此網站開啟彈出式視窗後再試一次。");
      return;
    }
    try {
      previewWindow.opener = null;
      previewWindow.document.open();
      previewWindow.document.write(buildFullItineraryHtml(options, returnUrl));
      previewWindow.document.close();
      setShowExportModal(false);
      previewWindow.focus();
    } catch (error) {
      previewWindow.close();
      console.error("完整行程匯出失敗：", error);
      alert("完整行程預覽建立失敗，請稍後再試。");
    }
  };

  const handleShowDetails = (placeId) => {
    if (!placesLib || !map) {
      setExploreDetailsError('地圖服務尚未就緒，請稍後重試。');
      return;
    }
    const requestId = detailsRequestIdRef.current + 1;
    detailsRequestIdRef.current = requestId;
    setIsFetchingDetails(true);
    setExploreDetailsError('');
    setIsSavedItemModal(false);
    try {
      // noinspection JSDeprecatedSymbols -- 相容目前已啟用的 Google Maps API；新版 Places 遷移需另行驗證金鑰。
      const service = new placesLib.PlacesService(map);
      service.getDetails({
        placeId: String(placeId),
        fields: ['name', 'rating', 'user_ratings_total', 'formatted_address', 'geometry', 'photos', 'reviews', 'opening_hours', 'website', 'formatted_phone_number', 'url', 'place_id']
      }, (place, status) => {
        if (requestId !== detailsRequestIdRef.current) return;
        setIsFetchingDetails(false);
        if (status === window.google.maps.places.PlacesServiceStatus.OK && place) {
          setDetailedPlace(place);
        } else {
          setExploreDetailsError('無法取得詳細資訊，請重試。');
        }
      });
    } catch {
      if (requestId !== detailsRequestIdRef.current) return;
      setIsFetchingDetails(false);
      setExploreDetailsError('無法取得詳細資訊，請重試。');
    }
  };

  const handleSavedItemDetails = (item, dayId = safeCurrentDay) => {
    if (isDragReleaseClick()) return;
    const matchingDetailsTrigger = [...document.querySelectorAll('[data-testid="place-details-trigger"]')]
      .find((element) => String(element.dataset.placeId || '') === String(item?.id || ''));
    const returnFocusTarget = matchingDetailsTrigger instanceof HTMLElement
      ? matchingDetailsTrigger
      : document.activeElement instanceof HTMLElement
      && document.activeElement !== document.body
        ? document.activeElement
        : null;
    setViewingPlaceDetail({
      dayId: String(dayId || safeCurrentDay || ''),
      item,
      returnFocusTarget,
    });
    setSavedPlaceGoogleDetails(null);
    setSavedPlaceGoogleError('');
    setIsFetchingSavedPlaceGoogle(false);
  };

  const handleMapAwareSavedItemDetails = (item, dayId = safeCurrentDay) => {
    if (isDragReleaseClick()) return;
    if (!isMobileViewport && activeTab === 'map' && isValidCoordinates(item?.lat, item?.lng)) {
      const nextDayId = String(dayId || safeCurrentDay);
      resetExploreState();
      setSelectedMapPlaceId(String(item.id || ''));
      if (nextDayId === String(safeCurrentDay)) focusMapOnPlace(item);
      else {
        pendingMapFocusRef.current = { item, dayId: nextDayId };
        mapCameraInteractionRef.current += 1;
        setCurrentDay(nextDayId);
      }
    }
    handleSavedItemDetails(item, dayId);
  };

  const handleLoadSavedPlaceGoogleDetails = (item) => {
    if (!item || isFetchingSavedPlaceGoogle) return;
    if (!placesLib || !map || !window.google?.maps?.places) {
      setSavedPlaceGoogleError('Google 地點服務尚未準備完成，請稍後再試。');
      return;
    }

    setIsFetchingSavedPlaceGoogle(true);
    setSavedPlaceGoogleError('');
    // noinspection JSDeprecatedSymbols -- 相容目前已啟用的 Google Maps API；新版 Places 遷移需另行驗證金鑰。
    const service = new placesLib.PlacesService(map);
    const fields = [
      'name',
      'rating',
      'user_ratings_total',
      'formatted_address',
      'geometry',
      'photos',
      'reviews',
      'opening_hours',
      'website',
      'formatted_phone_number',
      'url',
      'place_id',
    ];

    const finishWithError = (message) => {
      setIsFetchingSavedPlaceGoogle(false);
      setSavedPlaceGoogleDetails(null);
      setSavedPlaceGoogleError(message);
    };

    const fetchDetails = (placeId) => {
      service.getDetails({ placeId: String(placeId), fields }, (place, status) => {
        setIsFetchingSavedPlaceGoogle(false);
        if (status === window.google.maps.places.PlacesServiceStatus.OK && place) {
          setSavedPlaceGoogleDetails(place);
          setSavedPlaceGoogleError('');
        } else {
          setSavedPlaceGoogleDetails(null);
          setSavedPlaceGoogleError('無法取得這個景點的 Google 評價與照片。');
        }
      });
    };

    if (item.place_id) {
      fetchDetails(item.place_id);
      return;
    }

    const request = { query: String(item.name || item.customName || '') };
    if (isValidCoordinates(item.lat, item.lng)) {
      request.location = new window.google.maps.LatLng(Number(item.lat), Number(item.lng));
      request.radius = 80;
    }

    service.textSearch(request, (results, status) => {
      if (
        status === window.google.maps.places.PlacesServiceStatus.OK
        && Array.isArray(results)
        && results[0]?.place_id
      ) {
        fetchDetails(results[0].place_id);
      } else {
        finishWithError('Google Maps 找不到可對應的地點，仍可使用你自行加入的封面、菜單與連結。');
      }
    });
  };


  useEffect(() => {
    if (!IS_FIREBASE_EMULATOR || typeof window === "undefined") {
      return undefined;
    }

    const e2eWindow = /** @type {any} */ (window);

    const addTestPlace = () => {
      void handleAddPlaceFromSearch(
        safeCurrentDay || "Day 1",
        {
          name: "E2E 測試餐廳",
          formatted_address: "台北市信義區信義路五段 7 號",
          geometry: {
            location: {
              lat: () => 25.033,
              lng: () => 121.5654,
            },
          },
        },
        "e2e-test-place-id",
      );
    };

    const moveTestItineraryItem = ({
      sourceDay = safeCurrentDay || "Day 1",
      destinationDay = sourceDay,
      sourceIndex,
      destinationIndex,
    } = {}) => {
      const normalizedSourceIndex = Number(sourceIndex);
      const normalizedDestinationIndex = Number(destinationIndex);

      if (
        !Number.isInteger(normalizedSourceIndex)
        || !Number.isInteger(normalizedDestinationIndex)
      ) {
        return false;
      }

      handleDragEnd({
        source: {
          droppableId: String(sourceDay),
          index: normalizedSourceIndex,
        },
        destination: {
          droppableId: String(destinationDay),
          index: normalizedDestinationIndex,
        },
      });

      return true;
    };

    e2eWindow.__TRAVEL_E2E__ = {
      ...(e2eWindow.__TRAVEL_E2E__ || {}),
      addTestPlace,
      addTestPlaceDayId: safeCurrentDay || "Day 1",
      moveTestItineraryItem,
    };

    return () => {
      if (e2eWindow.__TRAVEL_E2E__?.addTestPlace === addTestPlace) {
        delete e2eWindow.__TRAVEL_E2E__.addTestPlace;
        delete e2eWindow.__TRAVEL_E2E__.addTestPlaceDayId;
      }

      if (
        e2eWindow.__TRAVEL_E2E__?.moveTestItineraryItem
        === moveTestItineraryItem
      ) {
        delete e2eWindow.__TRAVEL_E2E__.moveTestItineraryItem;
      }

      if (
        e2eWindow.__TRAVEL_E2E__
        && Object.keys(e2eWindow.__TRAVEL_E2E__).length === 0
      ) {
        delete e2eWindow.__TRAVEL_E2E__;
      }
    };
  }, [handleAddPlaceFromSearch, handleDragEnd, safeCurrentDay]);
  useEffect(() => {
    if (
      !capabilities.offlineCache ||
      !repository ||
      !roomId ||
      !isOnline ||
      isLoading ||
      loadError ||
      !meta ||
      !hasLoadedRoomRef.current ||
      syncStatus !== "saved" ||
      hasDirtyBranches(dirtyBranchesRef)
    ) {
      return;
    }

    const timer = setTimeout(() => {
      try {
        repository.writeOfflineSnapshot?.({
        meta,
        itinerary,
        expenseStats,
        expenses,
        checklistItems,
        tickets
        });
      } catch (error) {
        console.warn("Offline trip cache write failed:", error);
      }
    }, 500);

    return () => clearTimeout(timer);
  }, [capabilities.offlineCache, repository, isOnline, isLoading, loadError, meta, roomId, itinerary, expenseStats, expenses, checklistItems, tickets, syncStatus]);

  if (loadError) {
    return (
      <div style={{ backgroundColor: tripThemeColor }} className={`fixed inset-0 flex items-center justify-center p-6 ${t.mainText}`}>
        <div className={`w-full max-w-md rounded-3xl border p-8 text-center shadow-2xl ${t.modalBg} ${t.cardBorder}`}>
          <div className="text-5xl mb-4">⚠️</div>
          <h2 className="text-xl font-black mb-3">無法載入旅程資料</h2>
          <p className={`text-sm leading-6 mb-6 ${t.subText}`}>{loadError}</p>
          <button onClick={onBack} className="bg-blue-600 hover:bg-blue-500 text-white px-6 py-3 rounded-xl text-sm font-bold">
            返回旅程大廳
          </button>
        </div>
      </div>
    );
  }

  const mobileSyncStatusNode = capabilities.cloudSync ? (
    <SyncStatusIndicator status={!isOnline ? 'offline' : syncStatus} isLight={t.isLight} />
  ) : null;

  // The map top bar is the only mobile header that also carries the day
  // switcher, so the badge goes compact there to stop it squeezing the days.
  const mobileCompactSyncStatusNode = capabilities.cloudSync ? (
    <SyncStatusIndicator status={!isOnline ? 'offline' : syncStatus} compact isLight={t.isLight} />
  ) : null;

  const selectJourneyMode = mode => {
    journey.selectMode(mode);
    if (mode === 'live' && today) handleDaySwitch(today);
    if (activeTab !== 'plan') handleTabSelect('plan');
    closePlaceActionMenu();
  };
  const modeSwitcher = <div role="group" aria-label="旅程模式" className="journey-modes">
    {Object.entries({ plan: '規劃', live: '旅行中', journal: '回憶' }).map(([mode, label]) =>
      <button type="button" key={mode} aria-pressed={journey.mode === mode}
        onClick={() => selectJourneyMode(mode)}>{label}</button>)}
  </div>;
  const dayTools = <div className="journey-tools">
    <PendingPlacesButton planner={planner} />
    <DayPace dayId={safeCurrentDay} itinerary={itinerary} durations={routeDurations[safeCurrentDay]}
      startDate={meta?.startDate} onChooseRoute={setRouteDay} t={t} />
  </div>;
  const mobileSettingsMenu = (
    <AppSettingsMenu
      key={`mobile-trip-settings-${roomId}`}
      t={t}
      version={CURRENT_RELEASE_NOTES.version}
      triggerLabel="開啟旅程工具與設定"
      tripActions={tripSettingsActions}
      onOpenAppearance={openAppearanceDialog}
      onOpenReleaseNotes={onOpenReleaseNotes}
      onOpenFeatureIntroduction={onOpenFeatureIntroduction}
      onStartFeatureTour={onStartFeatureTour}
      onCheckUpdates={onCheckUpdates}
      isCheckingUpdates={isCheckingUpdates}
      accountNode={(
        <AccountSection
          user={accountUser}
          loading={authLoading}
          busy={authBusy}
          error={authError}
          onSignIn={onSignIn}
          onSignOut={onSignOut}
          roleLabel={capabilities.cloudSync ? (tripAccessRole === 'owner' ? '擁有者' : tripAccessRole === 'editor' ? '共同編輯' : '') : ''}
          contextLabel={capabilities.cloudSync ? (tripAccessRole === 'editor' ? '只有擁有者可以邀請或管理成員' : '雲端旅程') : '示範旅程 · 不與雲端同步'}
          t={t}
        />
      )}
    />
  );

  return (
    <>
      <style>{`
        .scrollbar-hide {
          -ms-overflow-style: none;
          scrollbar-width: none;
        }

        .scrollbar-hide::-webkit-scrollbar {
          display: none;
          width: 0;
          height: 0;
        }
      `}</style>

      <DragDropContext
        onBeforeCapture={handleDragBeforeCapture}
        onDragStart={handleDragStart}
        onDragUpdate={handleDragUpdate}
        onDragEnd={handleDragEnd}
        autoScrollerOptions={ITINERARY_DND_AUTO_SCROLLER_OPTIONS}
      >
        {(isLoading || !meta) ? (
          <TripDetailSkeleton
            t={t}
            tripThemeColor={tripThemeColor}
            onBack={onBack}
          />
        ) : (
        <div data-testid="active-trip-view" style={{ backgroundColor: tripThemeColor }} className={`fixed inset-0 flex flex-col font-sans overflow-hidden overscroll-none transition-colors duration-500 w-full max-w-[100vw] ${t.mainText}`}>
          {isMobileViewport ? (
            <>
              {activeTab === 'plan' ? (
                <>
                  <MobileTripHeader
                    compact={journey.mode !== 'plan'}
                    modeSwitcher={modeSwitcher}
                    meta={meta}
                    dayId={safeCurrentDay}
                    weather={weatherInfo[safeCurrentDay]}
                    t={t}
                    syncStatusNode={mobileCompactSyncStatusNode}
                    settingsNode={mobileSettingsMenu}
                    onBack={onBack}
                  />
                  <MobileDaySwitcher
                    today={today}
                    days={existingDays}
                    currentDay={safeCurrentDay}
                    startDate={meta.startDate}
                    onSelectDay={handleDaySwitch}
                    t={t}
                  />
                </>
              ) : null}
              {activeTab === 'map' ? (
                <MobileMapTopBar
                  days={existingDays}
                  currentDay={safeCurrentDay}
                  startDate={meta.startDate}
                  onSelectDay={handleDaySwitch}
                  onBack={onBack}
                  settingsNode={mobileSettingsMenu}
                  syncStatusNode={mobileCompactSyncStatusNode}
                  t={t}
                />
              ) : null}
              {(activeTab === 'ticket' || activeTab === 'expense') ? (
                <MobileCompactUtilityBar
                  onBack={onBack}
                  settingsNode={mobileSettingsMenu}
                  syncStatusNode={mobileSyncStatusNode}
                  t={t}
                />
              ) : null}
            </>
          ) : null}
          <div className="flex-1 flex overflow-hidden">

            <div className={`flex-col transition-opacity duration-200 md:border-r ${t.sidebarBg} ${t.cardBorder} ${activeTab === 'map' ? 'hidden md:flex md:w-2/3 lg:w-1/2' : 'flex w-full md:w-2/3 lg:w-1/2'}`}>
              {!isMobileViewport ? (
              <div className={`relative z-40 flex shrink-0 flex-wrap items-center justify-between gap-x-4 gap-y-1 border-b px-4 py-2 ${t.headerBg} ${t.cardBorder}`}>
                <div className="flex min-w-0 max-w-full basis-full items-center gap-2">
                  <button onClick={onBack} data-testid="back-to-lobby" aria-label="返回旅程大廳" className={`mr-1 flex h-11 w-11 shrink-0 items-center justify-center rounded-xl border transition-colors hover:border-(--travel-link) hover:text-(--travel-link) ${t.cardBg} ${t.cardBorder} ${t.subText}`}><Icon name="arrowLeft" /></button>
                  <div className="min-w-0 flex-1">
                    <div className="flex min-w-0 items-center gap-2">
                      <h1 data-testid="trip-detail-title" className={`max-w-75 truncate text-xl font-bold tracking-tight ${t.mainText}`}>{String(meta.title)}</h1>
                      {capabilities.cloudSync ? <SyncStatusIndicator status={!isOnline ? 'offline' : syncStatus} isLight={t.isLight} /> : null}
                    </div>
                    <p className={`flex min-w-0 items-center gap-1.5 text-xs font-semibold ${t.subText}`}><Icon name="location" size={15} className="shrink-0" /><span className="truncate">{String(meta.destination)} · {String(meta.transport)}</span></p>
                  </div>
                  {activeTab === 'plan' && modeSwitcher}
                  <TripCover className="hidden h-14 w-28 shrink-0 lg:block" />
                </div>
                <div className="flex max-w-full flex-wrap items-center gap-2">
                  <TripTabBar activeTab={activeTab} layout="desktop" onSelect={handleTabSelect} t={t} />
                  <button
                    onClick={() => setShowExportModal(true)}
                    className={`flex min-h-11 items-center gap-2 rounded-xl border px-3 text-sm font-bold transition-colors hover:border-(--travel-link) hover:text-(--travel-link) ${t.cardBg} ${t.cardBorder} ${t.mainText}`}
                    title="匯出完整行程或單日圖片"
                  >
                    <Icon name="print" size={17} /><span>匯出</span>
                  </button>
                  <button
                    onClick={() => setShowChecklistModal(true)}
                    className={`relative flex min-h-11 items-center gap-2 rounded-xl border px-3 text-sm font-bold transition-colors hover:border-(--travel-link) hover:text-(--travel-link) ${t.cardBg} ${t.cardBorder} ${t.mainText}`}
                    title={`共享清單：${sharedChecklistStats.completed}/${sharedChecklistStats.total} 已完成`}
                  >
                    <Icon name="checkCircle" size={17} />
                    <span>清單</span>
                    {sharedChecklistStats.total > 0 ? (
                      <span className={`ml-1 px-1.5 py-0.5 rounded-md font-mono ${sharedChecklistStats.open === 0 ? 'bg-emerald-500/15 text-(--travel-link)' : 'bg-blue-500/15 text-(--travel-link)'}`}>
                        {sharedChecklistStats.completed}/{sharedChecklistStats.total}
                      </span>
                    ) : null}
                  </button>
                  {!capabilities.sharing || tripAccessRole === 'owner' ? (
                    <button onClick={handleShareLink} className="flex min-h-11 items-center gap-2 rounded-xl bg-(--travel-brand-600) px-4 text-sm font-bold text-white transition-colors hover:bg-(--travel-brand-700)">
                      <Icon name="link" size={17} /> 共編
                    </button>
                  ) : null}
                  <AppSettingsMenu
                    key={`trip-settings-${roomId}`}
                     t={t}
                     version={CURRENT_RELEASE_NOTES.version}
                     triggerLabel="開啟旅程工具與設定"
                     tripActions={tripSettingsActions}
                     onOpenAppearance={openAppearanceDialog}
                     onOpenReleaseNotes={onOpenReleaseNotes}
                     onOpenFeatureIntroduction={onOpenFeatureIntroduction}
                     onStartFeatureTour={onStartFeatureTour}
                    onCheckUpdates={onCheckUpdates}
                    isCheckingUpdates={isCheckingUpdates}
                    accountNode={(
                      <AccountSection
                        user={accountUser}
                        loading={authLoading}
                        busy={authBusy}
                        error={authError}
                        onSignIn={onSignIn}
                        onSignOut={onSignOut}
                        roleLabel={capabilities.cloudSync ? (tripAccessRole === 'owner' ? '擁有者' : tripAccessRole === 'editor' ? '共同編輯' : '') : ''}
                        contextLabel={capabilities.cloudSync ? (tripAccessRole === 'editor' ? '只有擁有者可以邀請或管理成員' : '雲端旅程') : '示範旅程 · 不與雲端同步'}
                        t={t}
                      />
                    )}
                  />
                </div>
              </div>
              ) : null}

              {!isMobileViewport && (activeTab === 'plan' || activeTab === 'map') ? (
                <DesktopDayNavigator
                  tools={activeTab === 'plan' && journey.mode === 'plan' ? dayTools : null}
                  days={existingDays}
                  currentDay={safeCurrentDay}
                  startDate={meta.startDate}
                  onSelectDay={handleDaySwitch}
                  t={t}
                />
              ) : null}

              {activeTab === 'plan' && today && today !== safeCurrentDay &&
                <button type="button" className="journey-today" onClick={() => handleDaySwitch(today)}>回到今天 · {today}</button>}
              {activeTab === 'plan' && journey.mode === 'live' && <TravelDay
                key={safeCurrentDay} journey={journey} itinerary={itinerary} dayId={safeCurrentDay}
                days={existingDays} durations={routeDurations[safeCurrentDay]} t={t} planner={planner}
                weather={weatherInfo[safeCurrentDay]}
                canEdit={!planner.busy && (isExampleTrip || (isOnline && syncStatus !== 'saving' && syncStatus !== 'error'))}
                onExpense={item => { setQuickExpense({ name: stopName(item), dayId: safeCurrentDay }); openNewExpense(); }}
                onEdit={item => setEditingItemData({ item, dayId: safeCurrentDay })}
                onView={handleSavedItemDetails}
                onPlan={() => selectJourneyMode('plan')} onJournal={() => selectJourneyMode('journal')}
                ticketProps={{ tickets, members: membersList, activeMember: companion.member, repository, t,
                  onWallet: () => handleTabSelect('ticket'), openingTicketId, onOpenAttachment: handleOpenTicketAttachment }}
              />}
              {activeTab === 'plan' && journey.mode === 'journal' && <JourneyReview
                {...{ journey, itinerary, meta, journal, isOnline, t, confirm }} days={existingDays}
                accountUid={isExampleTrip ? '' : accountUser?.uid} total={expenseStats.totalExpense || 0}
                onExpense={() => handleTabSelect('expense')} onLive={() => selectJourneyMode('live')} onRecord={onRecordJourney}
              />}
              <div
                data-testid="itinerary-horizontal-scroll"
                onWheel={isMobileViewport ? undefined : handleItineraryWheel}
                className={`scrollbar-hide flex-1 ${
                  isMobileViewport
                    ? 'overflow-y-auto overflow-x-hidden'
                    : 'overflow-x-auto overscroll-x-contain p-3 gap-3 items-start'
                } ${((activeTab === 'plan' && journey.mode === 'plan') || (!isMobileViewport && activeTab === 'map')) ? (isMobileViewport ? 'block' : 'flex') : 'hidden'}`}
              >
                {isMobileViewport ? (activeTab === 'plan' && journey.mode === 'plan' ? (
                  <MobileItineraryTimeline
                    dayId={safeCurrentDay}
                    items={itinerary[safeCurrentDay]}
                    durations={routeDurations[safeCurrentDay]}
                    t={t}
                    controls={(
                      <div>
                      <div className="mb-[9px] flex min-w-0 flex-wrap items-center justify-between gap-[6px]">
                        <div className="min-w-[72px] flex-1">
                          <DayThemeButton dayId={safeCurrentDay} theme={meta.dayThemes?.[safeCurrentDay]} onEdit={handleDayThemeUpdate} mobile t={t} />
                          {pendingRoute ? (
                            <p className="mt-1 text-sm font-bold leading-5 text-(--travel-link)">正在估算車程</p>
                          ) : null}
                        </div>
                        <div className="flex shrink-0 items-center gap-1">
                          {itinerary[safeCurrentDay]?.length > 1 && <ScheduleButton dayId={safeCurrentDay} onOpen={openArrivalPreview} />}
                          {backupItin?.dayId === safeCurrentDay ? (
                            <button
                              type="button"
                              onClick={() => handleUndoOptimize(safeCurrentDay)}
                              aria-label="復原智慧排路線"
                              title="復原智慧排路線"
                              className={`flex min-h-11 min-w-11 items-center justify-center rounded-xl border text-sm ${t.cardBg} ${t.cardBorder} ${t.mainText}`}
                            >
                              <Icon name="reset" size={17} />
                            </button>
                          ) : null}
                          <button
                            type="button"
                            onClick={() => handleOptimizeRoute(safeCurrentDay)}
                            disabled={isOptimizing}
                            aria-label={isOptimizing ? '正在分析智慧排路線' : '智慧排路線'}
                            title="智慧排路線"
                            className="flex min-h-[44px] items-center justify-center gap-1 rounded-xl bg-(--travel-wash) px-2.5 text-sm font-bold text-(--travel-link) disabled:opacity-50"
                          >
                            <Icon name="map" size={17} />
                            <span>{isOptimizing ? '分析中…' : '排路線'}</span>
                          </button>
                        </div>
                      </div>
                      {isExampleTrip ? (
                        <p className={`mb-3 rounded-xl border px-3 py-2 text-sm font-bold leading-5 ${t.cardBg} ${t.cardBorder} ${t.subText}`}>
                          試試「智慧排路線」，比較調整前後的順序
                        </p>
                      ) : null}
                      </div>
                    )}
                    search={(
                      <>
                        {dayTools}
                        <PlanningSearch key={safeCurrentDay} planner={planner} dayId={safeCurrentDay} onAddPlace={handleAddPlaceFromSearch} />
                      </>
                    )}
                    onAddPlace={() => focusPlaceSearchInput(safeCurrentDay)}
                    onOpenDetails={handleSavedItemDetails}
                    onNavigate={(item) => openExternalUrl(getPlaceNavigationUrl(item))}
                    onOpenActionMenu={openPlaceActionMenu}
                    activeActionMenuId={activePlaceActionMenu?.id || ''}
                    registerActionTrigger={activeTab === 'plan' ? registerPlaceActionTrigger : undefined}
                    onEditTransit={(item, dayId) => setEditingItemData({ dayId, item })}
                  />
                ) : null) : (
                  <>
                  {existingDays.map(dayId => {
                  const { title, dateStr } = getDayDisplay(dayId, meta.startDate);
                  const isCurrent = safeCurrentDay === dayId;
                  const dayTheme = meta.dayThemes?.[dayId] || "";

                  return (
                    <div
                      key={String(dayId)}
                      id={`day-card-${dayId}`}
                      data-testid="itinerary-day-card"
                      data-day-id={String(dayId)}
                      onClick={(event) => handleDaySwitch(dayId, event)}
                      className={`min-w-85 flex flex-col max-h-full rounded-(--travel-radius-card) border p-3 transition-colors ${isCurrent ? `border-(--travel-link) ${t.cardBg} shadow-(--travel-shadow-card)` : `${t.cardBorder} hover:border-(--travel-link) ${t.expenseBlockBg}`}`}
                    >
                      <div className="mb-3 flex flex-col gap-1 group">
                        <div className="flex min-w-0 flex-wrap items-center gap-x-1.5 gap-y-1">
                          <h3 className={`shrink-0 text-xs font-bold uppercase tracking-wide ${t.subText}`}>{String(title)}</h3>
                          {dateStr ? <span className={`shrink-0 text-xs font-bold ${t.subText}`}>· {String(dateStr)}</span> : null}
                          {weatherInfo[dayId] && (
                            <span data-testid="desktop-day-weather" className={`ml-auto flex items-center gap-1 rounded px-1.5 py-0.5 text-xs font-semibold ${t.cardMetaBg}`}>
                              🌡️ {weatherInfo[dayId].temp} | 🌧️ {weatherInfo[dayId].rain}%
                            </span>
                          )}
                        </div>
                        <div
                          data-testid="day-theme-row"
                          className="grid items-start gap-2"
                          style={{ gridTemplateColumns: 'minmax(0,1fr) auto' }}
                        >
                          <DayThemeButton dayId={dayId} theme={dayTheme} onEdit={handleDayThemeUpdate} t={t} />

                          <div className="flex shrink-0 items-center gap-2">
                             {itinerary[dayId]?.length > 1 && <ScheduleButton dayId={dayId} onOpen={openArrivalPreview} />}
                             {backupItin && backupItin.dayId === dayId && (
                               <button
                                  onClick={() => handleUndoOptimize(dayId)}
                                  aria-label="復原智慧排路線"
                                  title="復原智慧排路線"
                                  className={`export-hide shrink-0 whitespace-nowrap rounded-lg border px-2 py-1.5 text-xs font-bold shadow-sm transition-all active:scale-95 hover:bg-red-500 hover:text-white hover:border-red-500 ${t.cardBg} ${t.cardBorder} ${t.mainText}`}
                               >
                                  ↩️<span className="hidden min-[420px]:inline"> 復原</span>
                               </button>
                             )}
                             <button
                                onClick={() => handleOptimizeRoute(dayId)}
                                disabled={isOptimizing}
                                aria-label={isOptimizing ? '正在分析智慧排路線' : '智慧排路線'}
                                title="智慧排路線"
                                className={`export-hide shrink-0 whitespace-nowrap rounded-lg border px-2 py-1.5 text-xs font-bold shadow-sm transition-all active:scale-95 ${isOptimizing ? 'opacity-50 cursor-not-allowed' : `hover:bg-blue-500 hover:text-white hover:border-blue-500`} ${t.cardBg} ${t.cardBorder} ${t.mainText}`}
                             >
                                {isOptimizing ? '🔄' : '🧭'}<span className="hidden min-[420px]:inline">{isOptimizing ? ' 分析中...' : ' 智慧排路線'}</span>
                             </button>
                          </div>
                         </div>
                         {isExampleTrip ? (
                           <p className={`export-hide mt-2 rounded-lg border px-2.5 py-2 text-xs font-bold ${t.cardBg} ${t.cardBorder} ${t.subText}`}>
                             試試「智慧排路線」，比較調整前後的順序
                           </p>
                         ) : null}
                         {(optimizationSummaries[dayId] || pendingRoutes[dayId]) && <div className="flex items-center gap-2 mt-0.5">
                          {optimizationSummaries[dayId] ? (
                            <span
                              title={`重新排列 ${optimizationSummaries[dayId].movedCount} 站，距離${optimizationSummaries[dayId].savedMeters >= 0 ? '減少' : '增加'} ${formatRouteDistance(Math.abs(optimizationSummaries[dayId].savedMeters))}`}
                              className="export-hide text-xs font-bold px-2 py-0.5 rounded-full border border-emerald-500/30 bg-emerald-500/10 text-(--travel-link)"
                            >
                              ✅ {optimizationSummaries[dayId].savedMinutes > 0 ? `預估省 ${formatRouteMinutes(optimizationSummaries[dayId].savedMinutes)}` : `距離少 ${formatRouteDistance(optimizationSummaries[dayId].savedMeters)}`}
                            </span>
                          ) : null}
                          {pendingRoutes[dayId] ? (
                            <span className="export-hide text-xs font-bold px-2 py-0.5 rounded-full border border-blue-500/30 bg-blue-500/10 text-(--travel-link) animate-pulse">
                              {dayId === safeCurrentDay ? '⏱ 正在估算車程' : '⏱ 切換此日後估算車程'}
                            </span>
                          ) : null}
                        </div>}
                      </div>

                      <div className="export-hide">
                         <PlanningSearch planner={planner} dayId={dayId} onAddPlace={handleAddPlaceFromSearch} />
                      </div>

                      <Droppable
                        droppableId={String(dayId)}
                        renderClone={(provided, _snapshot, rubric) => {
                          const cloneItem = (Array.isArray(itinerary[dayId])
                            ? itinerary[dayId]
                            : [])[rubric.source.index];
                          return (
                            <div
                              ref={provided.innerRef}
                              {...provided.draggableProps}
                              {...provided.dragHandleProps}
                              data-testid="itinerary-drag-clone"
                              data-mobile-layout="compact"
                              style={{
                                ...provided.draggableProps.style,
                                height: 'auto',
                              }}
                              className="grid max-h-18 max-w-60 transform-gpu grid-cols-[2.5rem_minmax(0,1fr)] items-center gap-2 overflow-hidden rounded-xl border border-white/80 bg-blue-600 p-2 text-white shadow-lg md:max-w-none md:grid-cols-[auto_minmax(0,1fr)] md:gap-3 md:rounded-2xl md:p-3 md:shadow-2xl"
                            >
                              <div className="flex w-10 shrink-0 flex-col items-center md:w-11">
                                <span className="flex h-7 w-7 items-center justify-center rounded-full bg-white/20 text-xs font-bold md:h-8 md:w-8">
                                  {rubric.source.index + 1}
                                </span>
                                {cloneItem?.time ? <span className="mt-0.5 text-xs font-bold md:mt-1">{String(cloneItem.time)}</span> : null}
                              </div>
                              <div className="min-w-0">
                                <p className="line-clamp-1 text-xs font-bold [overflow-wrap:anywhere] md:line-clamp-2 md:text-sm">
                                  {String(cloneItem?.customName || cloneItem?.name || '未命名景點')}
                                </p>
                                <p className="mt-1 hidden text-xs font-bold text-white/75 md:block">
                                  拖曳排序中
                                </p>
                              </div>
                            </div>
                          );
                        }}
                      >
                        {(provided) => (
                          <div
                            {...provided.droppableProps}
                            ref={provided.innerRef}
                            data-testid="itinerary-day-dropzone"
                            data-day-id={String(dayId)}
                            className="flex-1 overflow-y-auto min-h-37.5 pb-24 md:pb-6 scrollbar-hide"
                          >
                            {(!Array.isArray(itinerary[dayId]) || itinerary[dayId].length === 0) ? (
                              <EmptyState
                                testId="itinerary-empty-state"
                                className={`${t.cardBg} ${t.cardBorder} mt-2 max-w-none px-5 py-6`}
                                icon={(
                                  <svg viewBox="0 0 48 48" className="h-12 w-12" fill="none" stroke="currentColor" strokeWidth="2" aria-hidden="true">
                                    <path d="M12 36h24" />
                                    <path d="M16 32V14l8 4 8-4v18" />
                                    <path d="M24 18v14" />
                                    <circle cx="24" cy="10" r="3" />
                                  </svg>
                                )}
                                title="這一天還沒有行程"
                                primaryAction={{
                                  label: '新增景點',
                                  testId: 'itinerary-empty-add-place',
                                  onClick: () => focusPlaceSearchInput(dayId),
                                }}
                              />
                            ) : null}
                            {(/** @type {any[]} */ (Array.isArray(itinerary[dayId]) ? itinerary[dayId] : [])).map((item, index) => {
                              const displayName = item.customName || item.name;
                              const isCustomName = !!item.customName;
                              const transit = getTransitTimelinePresentation(item, routeDurations[dayId]?.[index]);
                              const actionMenuId = `${String(dayId)}-${String(item?.id || item?.place_id || item?.name || '')}`;
                              return (
                              <Draggable key={String(item.id)} draggableId={String(item.id)} index={index}>
                                {(prov, snap) => (
                                  <div ref={prov.innerRef} {...prov.draggableProps} className={`relative group mb-1 transition-transform ${snap.isDragging ? 'z-50' : ''}`}>

                                    <div
                                      data-testid="place-card"
                                      data-place-id={String(item.id)}
                                      data-mobile-layout="compact"
                                      className={`relative flex touch-pan-y flex-col overflow-hidden rounded-xl border p-2.5 transition-[box-shadow,border-color,transform] md:rounded-2xl md:p-3 ${snap.isDragging ? 'bg-blue-600 border-white shadow-2xl text-white' : `${t.itemBg} ${t.cardBorder} ${t.itemHover} cursor-pointer`}`}
                                      onClick={(event) => {
                                        if (!snap.isDragging) {
                                          if (!isMobileViewport && activeTab === 'map') event.stopPropagation();
                                          handleMapAwareSavedItemDetails(item, dayId);
                                        }
                                      }}
                                    >
                                      <div className="flex items-start gap-2 md:grid md:grid-cols-[3.75rem_minmax(0,1fr)_auto] md:items-center md:gap-3">
                                        <div
                                          {...prov.dragHandleProps}
                                          data-testid="place-drag-handle"
                                          data-place-id={String(item.id)}
                                          aria-label={['拖曳排序', item.time, displayName].filter(Boolean).join(' ')}
                                          onClick={(event) => event.stopPropagation()}
                                          className="flex min-h-11 w-11 touch-none select-none flex-col items-center shrink-0 cursor-grab [-webkit-touch-callout:none] active:cursor-grabbing hover:opacity-80 md:w-auto"
                                        >
                                           <div className="flex items-center gap-1">
                                             <span className={`flex h-6 w-6 items-center justify-center rounded-full p-1 text-xs font-bold md:h-7 md:w-7 md:p-1.5 ${snap.isDragging ? 'bg-white/20 text-white' : 'bg-(--travel-brand-600) text-white'}`}>
                                               {index + 1}
                                             </span>
                                             <span aria-hidden="true" className="export-hide text-sm leading-none">≡</span>
                                           </div>
                                           {item.time ? (
                                             <span
                                               data-testid="place-card-time"
                                               className={`mt-1 text-base font-bold leading-5 tabular-nums ${snap.isDragging ? 'text-white' : t.mainText}`}
                                             >
                                               {String(item.time)}
                                             </span>
                                           ) : null}
                                           {item.timeLocked ? (
                                             <span className="text-xs font-bold text-(--travel-rust)">時間固定</span>
                                           ) : null}
                                        </div>

                                        <div className="flex-1 min-w-0">
                                          <div className="min-w-0">
                                            <h3
                                              data-testid="place-card-title"
                                              className={`line-clamp-2 text-base font-bold leading-snug transition-colors [overflow-wrap:anywhere] group-hover:text-(--travel-link) ${snap.isDragging ? 'text-white' : t.mainText}`}
                                              title="點擊卡片查看詳細資訊"
                                              role="button"
                                              tabIndex={0}
                                              onKeyDown={(event) => {
                                                if (event.key === 'Enter' || event.key === ' ') {
                                                  event.preventDefault();
                                                  event.stopPropagation();
                                                  handleMapAwareSavedItemDetails(item, dayId);
                                                }
                                              }}
                                            >
                                              {String(displayName)}
                                              {isCustomName ? <span className="ml-1.5 text-xs font-normal opacity-60">({String(item.name)})</span> : null}
                                            </h3>
                                            {item.stayTime !== undefined ? (
                                              <p className={`mt-1 text-sm font-medium ${item.stayTime === "0" || item.stayTime === 0 ? 'text-(--travel-link)' : t.subText}`}>
                                                {formatStayTime(item.stayTime)}
                                              </p>
                                            ) : null}
                                          </div>

                                          <div
                                            data-testid="place-card-actions"
                                            data-layout="mobile-compact"
                                            className="export-hide mt-1.5 flex items-center justify-end gap-1.5 md:hidden"
                                          >
                                            <button
                                              type="button"
                                              onClick={(event) => {
                                                event.stopPropagation();
                                                openExternalUrl(getPlaceNavigationUrl(item));
                                              }}
                                              className={`flex min-h-11 shrink-0 items-center gap-1.5 rounded-xl border px-3 text-xs font-bold shadow-sm active:scale-95 ${snap.isDragging ? 'border-white/30 bg-white/15 text-white' : 'border-emerald-500/25 bg-emerald-500/10 text-(--travel-link)'}`}
                                              title="開啟導航"
                                              aria-label={`導航到${String(displayName)}`}
                                            >
                                              <Icon name="location" size={17} />
                                              <span>導航</span>
                                            </button>
                                            <button
                                              type="button"
                                              data-testid="place-action-menu-trigger"
                                              data-place-id={String(item.id)}
                                              aria-label="開啟景點操作"
                                              aria-haspopup="menu"
                                              aria-expanded={activePlaceActionMenu?.id === actionMenuId}
                                              aria-controls={activePlaceActionMenu?.id === actionMenuId ? `place-action-menu-${actionMenuId}` : undefined}
                                              ref={(node) => {
                                                if (node) placeActionTriggerRefs.current[actionMenuId] = node;
                                                else delete placeActionTriggerRefs.current[actionMenuId];
                                              }}
                                              onClick={(event) => openPlaceActionMenu(event, dayId, item)}
                                              className={`flex min-h-11 w-11 shrink-0 items-center justify-center rounded-xl border text-lg font-black shadow-sm active:scale-95 ${snap.isDragging ? 'border-white/25 bg-white/10 text-white' : `${t.cardBg} ${t.cardBorder} ${t.mainText}`}`}
                                            >
                                              ⋯
                                            </button>
                                          </div>

                                          {Array.isArray(item.tags) && item.tags.length > 0 ? (
                                            <div className="mt-2 hidden flex-wrap gap-1.5 md:flex">
                                              {item.tags.map((tag, idx) => (
                                                <span key={`tag-${idx}`} className={`rounded-md border px-2 py-0.5 text-xs ${snap.isDragging ? 'border-white/20 bg-white/10 text-white' : 'border-blue-500/20 bg-blue-500/10 text-(--travel-link)'}`}>
                                                  {String(tag)}
                                                </span>
                                              ))}
                                            </div>
                                          ) : null}
                                        </div>

                                        <button
                                          type="button"
                                          data-testid="place-info-trigger"
                                          onClick={(event) => {
                                            event.stopPropagation();
                                            if (!snap.isDragging) handleMapAwareSavedItemDetails(item, dayId);
                                          }}
                                          className={`export-hide hidden min-h-11 shrink-0 items-center gap-1.5 rounded-xl px-2 text-xs font-bold md:flex ${snap.isDragging ? 'bg-white/10 text-white' : 'bg-(--travel-wash) text-(--travel-link)'}`}
                                        >
                                          <Icon name="info" size={16} />
                                          <span>景點資訊</span>
                                        </button>
                                      </div>

                                    </div>

                                    {!snap.isDragging && index < itinerary[dayId].length - 1 && transit.state !== 'missing' ? (
                                      <button type="button" onClick={() => setEditingItemData({ dayId, item })}
                                        aria-label={`編輯交通方式：${transit.label}，${transit.detail}`}
                                        className={`relative z-10 mb-1 ml-10 flex min-h-9 items-center gap-1.5 border-l border-dashed border-(--travel-muted-ink)/60 pl-6 text-sm font-medium hover:border-(--travel-link) ${transit.state === 'error' ? 'text-red-500' : t.subText}`}>
                                        <TransitLeg presentation={transit} item={item} />
                                        <Icon name="edit" size={14} />
                                      </button>
                                    ) : null}
                                  </div>
                                )}
                              </Draggable>
                            );})}
                            {provided.placeholder}
                          </div>
                        )}
                      </Droppable>
                    </div>
                  );
                  })}
                  </>
                )}
              </div>

              <ExpenseSection
                activeMember={companion.member}
                t={t}
                isActive={activeTab === 'expense'}
                expenses={expenses}
                membersList={membersList}
                meta={meta}
                expenseStats={expenseStats}
                settlementModel={settlementModel}
                settlements={settlements}
                onCreateExpense={openNewExpense}
                onEditExpense={openExpenseEditor}
                onMarkTransferPaid={handleMarkTransferPaid}
                onCancelTransferPaid={handleCancelTransferPaid}
                settlementMutationId={settlementMutationId}
                onUpdateBudget={handleBudgetChange}
                onUpdateDefaultCurrency={handleExpenseDefaultCurrencyChange}
              />

              <TicketWalletSection
                offline={capabilities.offlineCache ? {
                  roomId, accountUid: accountUser?.uid, repository, isOnline,
                  snapshot: { meta, itinerary, expenseStats, expenses, checklistItems, tickets },
                } : null}
                key={roomId}
                isActive={activeTab === 'ticket'}
                tickets={tickets}
                members={membersList}
                activeMember={companion.member}
                startDate={meta.startDate}
                t={t}
                isSavingTicket={isSavingTicket}
                deletingTicketId={deletingTicketId}
                onCreateTicket={openNewTicket}
                onEditTicket={openTicketEditor}
                onDeleteTicket={deleteTicket}
                onOpenImage={openTicketImage}
                onOpenAttachment={handleOpenTicketAttachment}
                openingTicketId={openingTicketId}
                onCancelOpen={cancelTicketOpen}
                onCopyOrderNumber={handleCopyTicketOrderNumber}
              />

            </div>

            {/* 地圖區塊 */}
            <div data-testid="map-panel" className={`relative flex-1 transition-opacity duration-300 ease-in-out ${activeTab === 'map' ? 'flex' : 'hidden md:flex'}`}>
              <ParkingLayerController
                mode={mapMode}
                onModeChange={handleMapModeChange}
                roomId={isExampleTrip ? '' : roomId}
                dayId={safeCurrentDay}
                anchor={selectedMapPlace}
                placesLib={placesLib}
                canEdit={Boolean(repository)}
                onSavePlan={persistSelectedParkingPlan}
                onRemovePlan={removeSelectedParkingPlan}
                t={t}
                enableE2EProvider={IS_FIREBASE_EMULATOR}
                showSavedParkingCard={!isMobileViewport}
              >
                {({ markers, overlays, openParking, parkingAvailable, savedParkingKey, savedParkingPanel }) => (
                  <>
                    {!isMobileViewport && mapMode === 'none' && desktopMapFocused ? (
                      <button
                        type="button"
                        data-testid="desktop-map-show-full-day"
                        onClick={() => {
                          setDesktopMapFocused(false);
                          setMapOverviewRequest((request) => request + 1);
                        }}
                        className={`absolute left-3 top-3 z-40 flex min-h-11 items-center rounded-2xl border px-4 text-xs font-bold shadow-md ${t.headerBg} ${t.cardBorder} ${t.mainText}`}
                      >
                        顯示全日
                      </button>
                    ) : null}
                    {mapMode !== 'parking' ? (
                      <div className={`absolute top-3 z-40 ${mapMode === 'explore'
                        ? 'inset-x-3 lg:left-1/2 lg:right-auto lg:w-[calc(100%_-_1.5rem)] lg:max-w-125 lg:-translate-x-1/2'
                        : 'right-3 lg:left-1/2 lg:right-auto lg:-translate-x-1/2'}`}>
                        <MapExploreControls
                          open={mapMode === 'explore'}
                          query={exploreQuery}
                          scope={exploreScope}
                          anchorName={selectedMapPlace?.customName || selectedMapPlace?.name}
                          anchorAvailable={parkingAvailable}
                          resultCount={exploreResults.length}
                          searchStatus={exploreSearchStatus}
                          showDrivingParkingHint={selectedMapPlaceIsDriving}
                          onOpen={openGlobalExplore}
                          onClose={closeExplore}
                          onScopeChange={handleExploreScopeChange}
                          onQueryChange={handleExploreQueryChange}
                          onSearch={() => handleExploreSearch()}
                          onClear={() => clearExploreResults({ clearQuery: true })}
                          onSelectCategory={handleExploreSearch}
                          onOpenParking={() => {
                            focusMapOnPlace(selectedMapPlace);
                            openParking();
                          }}
                          t={t}
                        />
                      </div>
                    ) : null}
                    {isMobileViewport ? (
                      <MobileTripMapView
                        dayLabel={safeCurrentDay === today ? '今日' : getDayDisplay(safeCurrentDay, meta.startDate).dateStr || safeCurrentDay}
                        active={activeTab === 'map'}
                        itinerary={itinerary}
                        dayId={safeCurrentDay}
                        durations={routeDurations[safeCurrentDay]}
                        t={t}
                        exploreQuery={exploreQuery}
                        exploreResults={mapMode === 'explore' ? exploreResults : []}
                        selectedExplorePlaceId={selectedExploreItem?.place_id || ''}
                        onSelectExploreItem={selectExploreResult}
                        onRouteCalculated={handleRouteCalculated}
                        onOpenDetails={handleSavedItemDetails}
                        selectedPlaceId={selectedMapPlace?.id || ''}
                        onSelectedPlaceChange={(placeId) => {
                          mapCameraInteractionRef.current += 1;
                          resetExploreState();
                          setMapMode('none');
                          setSelectedMapPlaceId(placeId);
                        }}
                        mapExtraMarkers={<>{markers}{mapMode === 'none' && <PendingMarkers planner={planner} />}</>}
                        savedParkingKey={savedParkingKey}
                        savedParkingPanel={savedParkingPanel}
                        hideItinerarySheet={mapMode !== 'none'}
                        focusResetRequest={mapOverviewRequest}
                        dimItinerary={mapMode !== 'none'}
                      />
                    ) : (
                      <>
                        <Map id="main-map" style={{ width: '100%', height: '100%' }} defaultCenter={{lat: 22.99, lng: 120.20}} defaultZoom={13} mapId={MAP_ID}>
                          <Directions itinerary={itinerary} dayId={safeCurrentDay} onRouteCalculated={handleRouteCalculated} />
                          {currentMapPlaces.filter((item) => isValidCoordinates(item?.lat, item?.lng)).map((item, idx) => {
                            const selected = String(item.id) === String(selectedMapPlace?.id);
                            return (
                              <AdvancedMarker key={String(item.id)} position={{lat: Number(item.lat), lng: Number(item.lng)}} zIndex={selected ? 40 : 20 + idx} onClick={() => { resetExploreState(); setMapMode('none'); setSelectedMapPlaceId(String(item.id)); focusMapOnPlace(item); handleSavedItemDetails(item, safeCurrentDay); }}>
                                <Pin
                                  background={mapMode !== 'none' && !selected ? '#607b7d' : '#006966'}
                                  borderColor="#104744"
                                  glyphColor="#fff"
                                  glyphText={String(idx + 1)}
                                  scale={selected ? 1.15 : (mapMode !== 'none' ? 0.85 : 1)}
                                />
                              </AdvancedMarker>
                            );
                          })}
                          {markers}
                          {mapMode === 'none' && <PendingMarkers planner={planner} />}
                          {mapMode === 'explore' ? (Array.isArray(exploreResults) ? exploreResults : []).filter((place) => place?.geometry?.location).map((place) => {
                            const expStyle = getExploreIcon(exploreQuery);
                            const selected = String(place.place_id || '') === String(selectedExploreItem?.place_id || '');
                            return <AdvancedMarker key={String(place.place_id)} position={{lat: Number(place.geometry.location.lat()), lng: Number(place.geometry.location.lng())}} zIndex={selected ? 50 : undefined} onClick={() => selectExploreResult(place)}><Pin background={expStyle.bg} borderColor={expStyle.border} glyphColor={'#fff'} glyphText={expStyle.text} scale={selected ? 1.15 : 1} /></AdvancedMarker>;
                          }) : null}
                        </Map>
                      </>
                    )}
                    {mapMode === 'explore' && !selectedExploreItem ? (
                      <MapExploreResultSheet
                        results={exploreResults}
                        query={exploreQuery}
                        originItem={exploreOriginItem}
                        selectedPlaceId=""
                        onSelect={selectExploreResult}
                        t={t}
                      />
                    ) : null}
                    {mapMode === 'explore' && selectedExploreItem && !detailedPlace ? (
                      <MapExploreSelectionSheet
                        place={selectedExploreItem}
                        originItem={exploreOriginItem}
                        dayLabel={safeCurrentDay}
                        isAdding={isAddingPlace || planner.busy}
                        onSavePending={async () => {
                          if (await planner.save(selectedExploreItem)) returnToExploreResults();
                        }}
                        isFetchingDetails={isFetchingDetails}
                        detailsError={exploreDetailsError}
                        onBack={returnToExploreResults}
                        onShowDetails={() => handleShowDetails(selectedExploreItem.place_id)}
                        onAdd={(position) => {
                          void handleAddExploreToItinerary(selectedExploreItem, position);
                        }}
                        t={t}
                      />
                    ) : null}
                    {overlays}
                  </>
                )}
              </ParkingLayerController>
            </div>
          </div>

          <TripTabBar activeTab={activeTab} layout="mobile" onSelect={handleTabSelect} t={t} />
        </div>
        )}
      </DragDropContext>

      {/* 🌟 彈窗掛載區 */}
      {planner.opened !== null && meta && <PlacePlannerSheet planner={planner} />}
      {activePlaceActionMenu ? createPortal(
        <div
          id={`place-action-menu-${activePlaceActionMenu.id}`}
          data-testid="place-action-menu"
          data-place-id={String(activePlaceActionMenu.item?.id || '')}
          role="menu"
          aria-label="景點操作"
          className={`fixed grid gap-[6px] rounded-2xl border p-[8px] shadow-xl ${t.headerBg} ${t.cardBorder}`}
          style={{
            top: `${activePlaceActionMenu.top}px`,
            left: `${activePlaceActionMenu.left}px`,
            width: `${activePlaceActionMenu.width}px`,
            zIndex: 10050,
          }}
          onClick={(event) => event.stopPropagation()}
        >
          <button
            type="button"
            role="menuitem"
            data-testid="place-action-edit"
            onClick={(event) => {
              event.stopPropagation();
              const { dayId, item } = activePlaceActionMenu;
              const returnFocusTarget = placeActionTriggerRefs.current[activePlaceActionMenu.id] || null;
              closePlaceActionMenu();
              setEditingItemData({ dayId, item, returnFocusTarget });
            }}
            className={`flex min-h-[44px] items-center gap-[8px] rounded-xl px-[12px] text-left text-sm font-semibold transition-colors active:scale-95 ${t.mainText} hover:bg-(--travel-wash)`}
          >
            <Icon name="edit" size={18} /> 編輯
          </button>
          <button
            type="button"
            role="menuitem"
            data-testid="place-action-nearby"
            onClick={(event) => {
              event.stopPropagation();
              const { dayId, item } = activePlaceActionMenu;
              closePlaceActionMenu();
              handleSearchNearby(item, dayId);
            }}
            className={`flex min-h-[44px] items-center gap-[8px] rounded-xl px-[12px] text-left text-sm font-semibold transition-colors active:scale-95 ${t.mainText} hover:bg-(--travel-wash)`}
          >
            <Icon name="map" size={18} /> 找這站附近
          </button>
          <button
            type="button"
            role="menuitem"
            data-testid="place-action-copy"
            onClick={(event) => {
              event.stopPropagation();
              const { item } = activePlaceActionMenu;
              closePlaceActionMenu();
              setCopyingItem(item);
            }}
            className={`flex min-h-[44px] items-center gap-[8px] rounded-xl px-[12px] text-left text-sm font-semibold transition-colors active:scale-95 ${t.mainText} hover:bg-(--travel-wash)`}
          >
            <Icon name="clipboard" size={18} /> 複製
          </button>
          <button
            type="button"
            role="menuitem"
            data-testid="place-action-delete"
            onClick={(event) => {
              event.stopPropagation();
              const { dayId, item } = activePlaceActionMenu;
              closePlaceActionMenu({ restoreFocus: true });
              window.requestAnimationFrame(() => {
                void handleDeleteItineraryItem(dayId, item);
              });
            }}
            className="flex min-h-[44px] items-center gap-[8px] rounded-xl bg-red-500/10 px-[12px] text-left text-sm font-semibold text-red-700 transition-colors active:scale-95 hover:bg-red-500/15 dark:text-red-200"
          >
            <Icon name="trash" size={18} /> 刪除
          </button>
        </div>,
        document.body,
      ) : null}

      {arrivalPreview && (
        // A recent save notification must not cover the preview's action buttons.
        <div className="fixed inset-0 z-[10100]">
          <ArrivalTimeDialog
            preview={arrivalPreview}
            currentItems={itinerary[arrivalPreview.dayId]}
            onClose={() => setArrivalPreview(null)}
            onApply={applyArrivalPreview}
            t={t}
          />
        </div>
      )}
      {routeDay && (
        <RouteSegmentDialog dayId={routeDay} currentItems={itinerary[routeDay] || []}
          onClose={() => setRouteDay('')} onAnalyze={handleOptimizeRoute} t={t} />
      )}
      {optimizationPreview ? (
        <RouteOptimizationPreviewModal
          preview={optimizationPreview}
          onClose={() => setOptimizationPreview(null)}
          onApply={applyOptimizationPreview}
          onChooseSegment={() => { setOptimizationPreview(null); setRouteDay(optimizationPreview.dayId); }}
          t={t}
        />
      ) : null}

      {detailedPlace ? <PlaceDetailsModal place={detailedPlace} onClose={() => setDetailedPlace(null)} onAdd={isSavedItemModal ? null : (place, pos) => { void handleAddExploreToItinerary(place, pos); }} exploreOriginItem={exploreOriginItem} dayTitle={`${safeCurrentDay}（${getDayDisplay(safeCurrentDay, meta.startDate).title}）`} t={t} isFetching={isFetchingDetails} isAdding={isAddingPlace} /> : null}

      {viewingMemoItem ? <MemoViewModal item={viewingMemoItem} onClose={() => setViewingMemoItem(null)} t={t} /> : null}
      {editingItemData ? <EditItemModal
        key={`${editingItemData.dayId}:${editingItemData.item.id}`}
        item={editingItemData.item}
        items={itinerary[editingItemData.dayId]}
        durations={routeDurations[editingItemData.dayId]}
        hasFollowingItems={(itinerary[editingItemData.dayId] || []).some((candidate, index, items) => candidate.id === editingItemData.item.id && index < items.length - 1)}
        roomId={capabilities.firebaseStorage ? roomId : ''} onSave={saveEditedItem} onOpenAttachment={openAttachmentDocument} returnFocusTarget={editingItemData.returnFocusTarget || null} onSaveError={() => {
        setSyncStatus('error');
        toast.error({
          title: '無法更新景點',
          description: '請檢查網路連線後再試一次。',
        });
      }} onClose={() => setEditingItemData(null)} t={t} /> : null}
      {copyingItem ? <CopyItemModal item={copyingItem} existingDays={existingDays} onClose={() => setCopyingItem(null)} onCopy={handleCopyItem} t={t} /> : null}
      {showExportModal ? (
        <ExportItineraryModal
          days={sortDayIds(existingDays)}
          currentDay={safeCurrentDay}
          isExportingImage={isExporting}
          onClose={() => setShowExportModal(false)}
          onExportFull={handleExportFullItinerary}
          onExportDay={(dayId) => void handleExportDayImage(dayId)}
          t={t}
        />
      ) : null}
      {showAppearanceDialog ? (
        <AppearanceDialog
          context="trip"
          color={tripThemeColor}
          onColorChange={handleColorChange}
          onClose={closeAppearanceDialog}
          t={t}
        />
      ) : null}
      {showChecklistModal ? (
        <ChecklistModal
          items={checklistItems}
          members={membersList}
          activeMember={companion.member}
          onRequestCompanion={requestCompanion}
          onClose={() => setShowChecklistModal(false)}
          onCreate={(draft) => {
            if (!companion.isCurrent() || (draft.scope === 'personal' && !companion.isValidMember(draft.owner))) return;
            handleCreateChecklistItem(draft);
          }}
          onUpdate={(item) => {
            if (!companion.isCurrent()) return;
            const wasCompleted = checklistItems.find(previous => previous.id === item.id)?.completed;
            if (item.completed && !wasCompleted && (!companion.isValidMember(companion.member) || item.completedBy !== companion.member)) {
              requestCompanion();
              return;
            }
            handleUpdateChecklistItem(item);
          }}
          onDelete={(id) => { if (companion.isCurrent()) handleDeleteChecklistItem(id); }}
          onBulkCreate={(drafts) => {
            if (!companion.isCurrent() || drafts.some(draft => draft.scope === 'personal' && !companion.isValidMember(draft.owner))) return;
            handleBulkCreateChecklistItems(drafts);
          }}
          onClearCompleted={(scope, owner) => { if (companion.isCurrent()) handleClearCompletedChecklistItems(scope, owner); }}
          t={t}
        />
      ) : null}
      {showExpenseModal ? (
        <ExpenseModal
          members={membersList}
          existingDays={[PRE_TRIP_ID, ...existingDays]}
          startDate={meta.startDate}
          defaultItem={quickExpense?.name || ''}
          defaultDay={editingExpense?.dayId || quickExpense?.dayId || resolveExpenseDefaultDay({
            startDate: meta.startDate,
            days: [PRE_TRIP_ID, ...existingDays],
            selectedDay: safeCurrentDay,
          })}
          defaultCurrency={getSuggestedExpenseCurrency(meta)}
          expense={editingExpense}
          defaultPayer={companion.member}
          onClose={closeExpenseEditor}
          onSave={(expense) => {
            const paymentMembers = expense.payments ? Object.keys(expense.payments) : [expense.payer];
            if (!companion.isCurrent() || paymentMembers.some((member) => !companion.isValidMember(member))) {
              alert('旅程、帳號或付款人已變更，請重新確認；未儲存這筆記帳。');
              return Promise.reject(new Error('Expense context is no longer valid'));
            }
            return handleSaveExpense(expense);
          }}
          onDelete={handleDeleteExpense}
          onDuplicate={(expense) => {
            const paymentMembers = expense.payments ? Object.keys(expense.payments) : [expense.payer];
            if (companion.isCurrent() && paymentMembers.every((member) => companion.isValidMember(member))) handleDuplicateExpense(expense);
          }}
          t={t}
        />
      ) : null}
      {ticketEditorState ? (
        <TicketEditorModal
          itinerary={itinerary}
          mode={ticketEditorState.mode}
          ticket={ticketEditorState.ticket}
          members={membersList}
          existingDays={existingDays}
          startDate={meta.startDate}
          defaultDayId={safeCurrentDay}
          activeMember={companion.member}
          uploadProgress={uploadProgress}
          t={t}
          onClose={closeTicketEditor}
          onSubmit={saveTicket}
        />
      ) : null}
      {fullscreenTicket ? <FullscreenTicketModal ticket={fullscreenTicket} onClose={closeFullscreenTicket} returnFocusTarget={ticketReturnFocusRef.current} t={t} /> : null}
      {viewingPlaceDetail ? (
        <PlaceItemDetailModal
          key={`place-detail-${String(viewingPlaceDetail.item?.id || viewingPlaceDetail.dayId)}`}
          item={viewingPlaceDetail.item}
          googlePlace={savedPlaceGoogleDetails}
          googleError={savedPlaceGoogleError}
          isFetchingGoogle={isFetchingSavedPlaceGoogle}
          onLoadGoogle={handleLoadSavedPlaceGoogleDetails}
          onClose={() => {
            setViewingPlaceDetail(null);
            setSavedPlaceGoogleDetails(null);
            setSavedPlaceGoogleError('');
            setIsFetchingSavedPlaceGoogle(false);
          }}
          onEdit={() => {
            setEditingItemData({
              dayId: viewingPlaceDetail.dayId,
              item: viewingPlaceDetail.item,
              returnFocusTarget: viewingPlaceDetail.returnFocusTarget || null,
            });
            setViewingPlaceDetail(null);
            setSavedPlaceGoogleDetails(null);
            setSavedPlaceGoogleError('');
          }}
          onNavigate={(item) => openExternalUrl(getPlaceNavigationUrl(item))}
          onSearchNearby={() => {
            const target = viewingPlaceDetail;
            setViewingPlaceDetail(null);
            setSavedPlaceGoogleDetails(null);
            setSavedPlaceGoogleError('');
            if (target) handleSearchNearby(target.item, target.dayId);
          }}
          onCopy={() => {
            const target = viewingPlaceDetail;
            setViewingPlaceDetail(null);
            setSavedPlaceGoogleDetails(null);
            setSavedPlaceGoogleError('');
            if (target) setCopyingItem(target.item);
          }}
          onDelete={() => {
            const target = viewingPlaceDetail;
            setViewingPlaceDetail(null);
            setSavedPlaceGoogleDetails(null);
            setSavedPlaceGoogleError('');
            if (target) void handleDeleteItineraryItem(target.dayId, target.item);
          }}
          onViewMenu={(item) => setViewingPlaceResources({ item, mode: 'menu' })}
          onViewPhoto={(photo) => setViewingPlacePhoto(photo)}
          onOpenResource={openAttachmentDocument}
          t={t}
        />
      ) : null}
      {viewingPlacePhoto ? (
        <PlacePhotoLightbox
          key={`place-photo-${String(viewingPlacePhoto.url)}`}
          photo={viewingPlacePhoto}
          onClose={() => setViewingPlacePhoto(null)}
        />
      ) : null}
      {viewingPlaceResources ? (
        <PlaceResourcesModal
          key={`place-resources-${String(viewingPlaceResources.item?.id || 'item')}-${viewingPlaceResources.mode}`}
          item={viewingPlaceResources.item}
          mode={viewingPlaceResources.mode}
          onOpenResource={openAttachmentDocument}
          onClose={() => setViewingPlaceResources(null)}
        />
      ) : null}
      {showCompanionPicker ? (
        <CompanionPicker
          key={companion.key}
          identity={companion}
          members={membersList}
          introduction={showCompanionIntroduction}
          onClose={() => setCompanionPickerKey('')}
          t={t}
        />
      ) : null}
      <DndDebugPanel />
    </>
  );
};

export default TripDetail;
