import React, { useEffect, useRef } from 'react';

import { getDayDisplay } from '../../helpers.js';

export function MobileDaySwitcher({
  days,
  currentDay,
  today,
  startDate,
  onSelectDay,
  t,
  wrapperClassName,
}) {
  const selected = useRef(null);
  useEffect(() => {
    selected.current?.scrollIntoView?.({ block: 'nearest', inline: 'nearest' });
  }, [currentDay]);
  return (
    <nav
      data-testid="mobile-day-switcher"
      aria-label="選擇行程日期"
      className={wrapperClassName ?? `shrink-0 border-b px-[14px] py-[7px] ${t.headerBg} ${t.cardBorder}`}
    >
      <div className="scrollbar-hide mx-auto flex max-w-xl gap-[5px] overflow-x-auto overscroll-x-contain">
        {(Array.isArray(days) ? days : []).map((dayId) => {
          const { title, dateStr } = getDayDisplay(dayId, startDate);
          const isCurrent = currentDay === dayId;
          const [date, weekday] = dateStr.split(' ');

          return (
            <button
              key={String(dayId)}
              ref={isCurrent ? selected : null}
              type="button"
              data-testid="itinerary-day-switch-button"
              data-day-id={String(dayId)}
              aria-label={dateStr ? `${title} ${dateStr}` : title}
              aria-pressed={isCurrent}
              aria-current={isCurrent ? 'date' : undefined}
              onClick={(event) => onSelectDay(dayId, event)}
              className={`flex min-h-[44px] grow shrink-0 items-center justify-center gap-[5px] rounded-xl px-[8px] text-sm font-semibold tabular-nums transition-[background-color,color,transform] duration-200 active:scale-[0.98] ${
                isCurrent
                  ? 'bg-(--travel-brand-600) text-white'
                  : `${t.subText} hover:bg-(--travel-wash)`
              }`}
            >
              {date ? (
                <>
                  <strong className="text-base">{date}</strong>
                  {dayId === today ? <span className="text-xs">今天</span> : weekday ? <span className="text-xs">{weekday}</span> : null}
                </>
              ) : title}
            </button>
          );
        })}
      </div>
    </nav>
  );
}
