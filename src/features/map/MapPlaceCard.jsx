import React, { useState } from 'react';
import { Icon } from '../../components/ui/Icon.jsx';

export function MapPlaceCard({
  entry,
  selected,
  t,
  onSelect,
  onOpenDetails,
}) {
  const [failedPhotoUrl, setFailedPhotoUrl] = useState('');
  const showPhoto = Boolean(entry.photoUrl) && failedPhotoUrl !== entry.photoUrl;
  const savedParkingText = t.isLight === false ? 'text-blue-200' : 'text-blue-700';

  return (
    <article
      data-testid="map-place-card"
      data-place-id={entry.id}
      data-order={String(entry.order)}
      aria-selected={selected}
      className={`w-[clamp(8.25rem,38vw,10rem)] shrink-0 snap-center rounded-2xl border p-1.5 transition-[border-color,background-color] ${
        selected
          ? 'border-blue-500 ring-2 ring-blue-500/30'
          : t.cardBorder
      } ${t.itemBg}`}
    >
      <button
        type="button"
        data-testid="map-place-card-select"
        onClick={() => {
          if (selected) onOpenDetails?.(entry.item);
          else onSelect?.(entry);
        }}
        className="w-full min-w-0 rounded-xl text-left focus-visible:outline-2 focus-visible:outline-blue-500"
        aria-label={`${selected ? '查看' : '選擇'}第 ${entry.order} 站 ${entry.name}`}
      >
        <div className={`relative h-11 overflow-hidden rounded-xl ${t.cardMetaBg}`}>
          {showPhoto ? (
            <img
              src={entry.photoUrl}
              alt=""
              className="h-full w-full object-cover"
              loading="lazy"
              decoding="async"
              onError={() => setFailedPhotoUrl(entry.photoUrl)}
            />
          ) : (
            <div
              data-testid="map-place-photo-fallback"
              className={`flex h-full items-center justify-center bg-(--travel-wash) ${t.subText}`}
              aria-label="沒有景點照片"
            >
              <Icon name="location" />
            </div>
          )}
          <span className="absolute left-1.5 top-2 flex h-7 min-w-7 items-center justify-center rounded-full bg-blue-600 px-2 text-xs font-bold text-white">
            {entry.order}
          </span>
        </div>
        <div className="mt-1 min-w-0">
          <p className="text-sm font-bold tabular-nums text-(--travel-link)">
            {entry.time || '時間未定'}
          </p>
          <h3 className={`line-clamp-2 text-sm font-semibold leading-4 [overflow-wrap:anywhere] ${t.mainText}`}>
            {entry.name}
          </h3>
          {!entry.hasCoordinates ? (
            <span
              data-testid="map-place-no-location"
              className="mt-1 inline-flex rounded-full border border-amber-500/30 bg-amber-500/10 px-2 py-0.5 text-xs font-bold text-(--travel-rust)"
            >
              無定位
            </span>
          ) : null}
          {entry.item?.parkingPlan ? (
            <span
              data-testid="map-place-saved-parking"
              className={`mt-1 inline-flex max-w-full truncate rounded-full border border-blue-500/30 bg-blue-500/10 px-2 py-0.5 text-xs font-bold ${savedParkingText}`}
            >
              已選停車場 · {entry.item.parkingPlan.name || 'Google Maps'}
            </span>
          ) : null}
        </div>
      </button>
    </article>
  );
}
