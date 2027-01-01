import React from 'react';

import { Icon } from '../../components/ui/Icon.jsx';
import TripCover from '../../components/ui/TripCover.jsx';
import { getDayDisplay, getDayNumber } from '../../helpers.js';

export function MobileTripHeader({
  meta,
  dayId,
  weather,
  t,
  modeSwitcher,
  compact,
  syncStatusNode,
  settingsNode,
  onBack,
}) {
  const { dateStr } = getDayDisplay(dayId, meta?.startDate);
  const weatherTemperature = String(weather?.temp || '');
  const weatherRain = Number.isFinite(Number(weather?.rain))
    ? `${Number(weather.rain)}%`
    : '';

  return (
    <header
      data-testid="mobile-trip-header"
      className={`relative z-50 shrink-0 px-[14px] pt-[max(4px,env(safe-area-inset-top))] ${t.headerBg}`}
    >
      <div
        data-testid="mobile-trip-utility-row"
        className="@container mx-auto flex max-w-xl min-w-0 items-center justify-between gap-[6px] pb-[5px]"
      >
        <button
          type="button"
          data-testid="back-to-lobby"
          onClick={onBack}
          aria-label="返回旅程大廳"
          className="flex min-h-[44px] min-w-[44px] shrink-0 items-center gap-[6px] rounded-xl text-sm font-bold text-(--travel-link)"
        >
          <Icon name="arrowLeft" />
          {!modeSwitcher && <span className="hidden @min-[17rem]:inline">全部旅程</span>}
        </button>
        {modeSwitcher}
        {syncStatusNode ? (
          <div data-testid="mobile-trip-sync-status" className="ml-auto min-w-0">
            {syncStatusNode}
          </div>
        ) : null}
        <div className="shrink-0 [&>button]:h-[44px]! [&>button]:min-h-[44px]! [&>button]:w-[44px]! [&>button>svg]:h-[20px]! [&>button>svg]:w-[20px]!">
          {settingsNode}
        </div>
      </div>
      <TripCover className="mx-auto max-w-xl">
        <div
          data-testid="mobile-trip-summary"
          data-compact={compact || undefined}
          className="grid min-h-[126px] min-w-0 items-start gap-[8px] p-[12px] text-[#133e38] [@media(max-height:640px)]:min-h-[98px]"
          style={{ gridTemplateColumns: 'minmax(0, 1fr) clamp(88px, 26vw, 110px)' }}
        >
          <div className="min-w-0">
            <div data-testid="mobile-trip-metadata" className="flex min-w-0 items-center gap-[6px] text-xs font-bold">
              {dateStr ? <span className="shrink-0 tabular-nums">{dateStr}</span> : null}
              {meta?.destination ? <span className="truncate">{String(meta.destination)}</span> : null}
            </div>
            <h1
              data-testid="trip-detail-title"
              className="mt-[4px] line-clamp-2 min-w-0 text-xl font-extrabold leading-tight [overflow-wrap:anywhere] [text-shadow:0_1px_5px_#fff7de,0_0_10px_#fff7de]"
            >
              {String(meta?.title || '旅程')}
            </h1>
          </div>
          <div
            data-testid="mobile-trip-weather"
            className="grid min-h-[66px] min-w-0 place-content-center rounded-[30px] border-[3px] border-double border-[#a74b2f] bg-[#fff5df]/95 px-[4px] py-[5px] text-center text-xs font-semibold leading-snug text-[#813b25] [overflow-wrap:anywhere]"
          >
            {weather ? (
              <>
                <strong data-testid="mobile-trip-weather-temperature" className="font-bold tabular-nums">
                  {weatherTemperature}
                </strong>
                {weather.description || weather.icon ? (
                  <span>
                    <span aria-hidden="true">{weather.icon}</span> {weather.description}
                  </span>
                ) : null}
                {weatherRain ? <span data-testid="mobile-trip-weather-rain">降雨 {weatherRain}</span> : null}
              </>
            ) : (
              <>
                <strong className="tracking-wider">DAY {String(getDayNumber(dayId)).padStart(2, '0')}</strong>
                <span>天氣未載入</span>
              </>
            )}
          </div>
        </div>
      </TripCover>
    </header>
  );
}
