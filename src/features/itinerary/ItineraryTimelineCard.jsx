import React from 'react';

import { Icon } from '../../components/ui/Icon.jsx';
import { formatStayTime } from '../../helpers.js';

export function ItineraryTimelineCard({
  item,
  index,
  isLast,
  isDragging,
  t,
  dragHandleProps,
  actionMenuId,
  actionMenuExpanded,
  registerActionTrigger,
  onOpenDetails,
  onNavigate,
  onOpenActionMenu,
}) {
  const displayName = String(item?.customName || item?.name || '未命名景點');
  const stayLabel = item?.stayTime === undefined
    ? ''
    : `預計停留 ${formatStayTime(item.stayTime)}`;

  return (
    <div
      data-testid="place-card"
      data-place-id={String(item?.id || '')}
      data-mobile-layout="timeline"
      data-component="timeline-place-item"
      className="grid grid-cols-[var(--time-column)_minmax(0,1fr)] gap-[8px]"
    >
      <div className="relative">
        {index > 0 && (
          <span className="pointer-events-none absolute top-0 right-[11px] h-[34px] border-l border-dashed border-(--travel-muted-ink)/60" aria-hidden="true" />
        )}
        {!isLast && (
          <span className="pointer-events-none absolute top-[34px] right-[11px] bottom-0 border-l border-dashed border-(--travel-muted-ink)/60" aria-hidden="true" />
        )}
        <div
          {...dragHandleProps}
          data-testid="place-drag-handle"
          data-place-id={String(item?.id || '')}
          aria-label={['拖曳排序', item?.time, displayName].filter(Boolean).join(' ')}
          onClick={(event) => event.stopPropagation()}
          className={`relative mt-[12px] flex min-h-[44px] w-full touch-none select-none items-center justify-between gap-[4px] [-webkit-touch-callout:none] active:cursor-grabbing ${
            isDragging ? 'cursor-grabbing' : 'cursor-grab'
          }`}
        >
          {item?.time ? (
            <time
              data-testid="place-card-time"
              className={`text-[clamp(17px,1.075rem,28px)] font-bold tracking-tight tabular-nums ${t.mainText}`}
            >
              {String(item.time)}
            </time>
          ) : null}
          <span className="ml-auto flex size-[23px] shrink-0 items-center justify-center rounded-full border border-(--travel-link) bg-(--travel-surface) text-[clamp(12px,0.75rem,14px)] font-bold text-(--travel-link)">
            {index + 1}
          </span>
        </div>
      </div>

      <article
        data-testid="timeline-place-card-surface"
        className={`relative grid min-w-0 touch-pan-y grid-cols-[minmax(0,1fr)_auto] items-center gap-x-[4px] rounded-xl pt-[12px] pb-[6px] ${
          isDragging ? 'bg-(--travel-wash)' : ''
        }`}
      >
        <button
          type="button"
          data-testid="place-details-trigger"
          data-place-id={String(item?.id || '')}
          aria-label={`查看 ${displayName} 詳細資訊`}
          aria-haspopup="dialog"
          title="查看景點詳細資訊"
          onClick={() => {
            if (!isDragging) onOpenDetails?.(item);
          }}
          className="absolute inset-y-0 right-[100px] left-0 z-10 rounded-xl bg-transparent"
        />
        <div className="min-w-0">
          <h3
            data-testid="place-card-title"
            className={`line-clamp-2 min-w-0 text-base font-bold leading-snug [overflow-wrap:anywhere] ${t.mainText}`}
          >
            {displayName}
          </h3>
          {item?.timeLocked && <span className="text-xs font-bold text-(--travel-rust)">時間固定</span>}
          {stayLabel ? (
            <p
              data-testid="place-card-stay"
              className={`mt-[3px] text-sm leading-5 [overflow-wrap:anywhere] ${t.subText}`}
            >
              {stayLabel}
            </p>
          ) : null}
        </div>

        <div
          data-testid="place-card-actions"
          data-layout="mobile-timeline"
          className="export-hide relative z-20 flex shrink-0 items-center gap-[8px]"
        >
          <button
            type="button"
            onClick={(event) => {
              event.stopPropagation();
              onNavigate?.(item);
            }}
            className="flex size-[44px] items-center justify-center rounded-full text-(--travel-link) active:scale-95"
            aria-label={`導航到${displayName}`}
            title="開啟導航"
          >
            <span className="grid size-[36px] place-items-center rounded-full bg-(--travel-wash)">
              <Icon name="location" size={18} />
            </span>
          </button>
          <button
            type="button"
            data-testid="place-action-menu-trigger"
            data-place-id={String(item?.id || '')}
            aria-label={`開啟${displayName}的景點操作`}
            aria-haspopup="menu"
            aria-expanded={actionMenuExpanded}
            aria-controls={actionMenuExpanded ? `place-action-menu-${actionMenuId}` : undefined}
            ref={(node) => registerActionTrigger?.(actionMenuId, node)}
            onClick={(event) => {
              event.preventDefault();
              event.stopPropagation();
              onOpenActionMenu?.(event, item);
            }}
            className={`flex size-[44px] items-center justify-center rounded-full active:scale-95 hover:bg-(--travel-wash) ${t.mainText}`}
          >
            <Icon name="more" />
          </button>
        </div>
      </article>
    </div>
  );
}
