import React from 'react';

import TripCover from './ui/TripCover.jsx';
import { Icon } from './ui/Icon.jsx';

export function TripCard({
  trip,
  onOpen,
  onEdit,
  onDelete,
  onHide,
  onRetry,
  onRemove,
  onReset,
  onArchive,
  archiveLabel = '收進回憶',
  offlineSummary,
  featured = false,
  titleTestId = 'trip-card-title',
}) {
  const cardColor = String(trip?.themeColor || '#1e293b');
  const roomId = String(trip?.roomId || '');
  const title = String(trip?.title || '未命名旅程');
  const role = ['owner', 'editor'].includes(String(trip?.role)) ? String(trip.role) : '';
  const companions = Array.isArray(trip?.members) ? trip.members.filter(Boolean).join(', ') : '';
  const isOwner = role === 'owner';
  const isDeleting = trip?.accessStatus === 'deleting';
  const isUnavailable = trip?.accessStatus === 'unavailable';
  const canOpen = !isDeleting && !isUnavailable && typeof onOpen === 'function';
  const stampPlace = String(trip?.destination || '').trim();
  const stampDate = /^\d{4}-\d{2}-\d{2}$/.test(trip?.startDate) ? trip.startDate.slice(5).replace('-', '.') : '';
  const cardContent = (
    <>
      {featured && canOpen && (
        <TripCover className="trip-cover--panorama mb-3">
          {stampDate && <span className="travel-stamp" aria-hidden="true">
            {stampPlace && stampPlace.length <= 3 ? stampPlace : '旅行'}
            <small>{stampDate}</small>
          </span>}
        </TripCover>
      )}
      <div className="lobby-card-title mb-1">
        <h2 data-testid={titleTestId} className="line-clamp-2 min-w-0 flex-1 wrap-anywhere text-lg font-bold leading-snug">
          {title}
        </h2>
        {canOpen && <Icon name="chevronRight" className="shrink-0 text-[var(--travel-link)]" />}
      </div>
      {isDeleting || isUnavailable ? (
        <p
          role={isUnavailable ? 'status' : undefined}
          className="text-sm font-bold leading-6 text-[var(--travel-muted-ink)]"
        >
          {isDeleting
            ? '永久刪除要求處理中；系統正凍結存取並在背景清除資料。'
            : '旅程資料暫時無法載入，其他旅程仍可正常使用。'}
        </p>
      ) : (
        <>
          {trip?.destination ? <p className="mb-2 flex items-center gap-2 truncate text-sm font-bold text-[var(--travel-muted-ink)]">
            <Icon name="location" size={17} className="shrink-0" />
            <span className="truncate">{trip.destination}</span>
          </p> : null}
          <div className="grid gap-1.5">
            <p className="flex items-center gap-2 text-sm font-semibold text-[var(--travel-muted-ink)]">
              <Icon name="calendar" size={16} className="shrink-0" />
              <span className="min-w-0">
                {String(trip?.startDate || '').replace(/-/g, '/')}
                <span className="mx-1.5 opacity-60">–</span>
                {String(trip?.endDate || '').replace(/-/g, '/')}
              </span>
            </p>
            {companions ? <p className="flex items-center gap-2 truncate text-sm font-semibold text-[var(--travel-muted-ink)]">
              <Icon name="users" size={16} className="shrink-0" />
              <span className="truncate">旅伴：{companions}</span>
            </p> : null}
          </div>
          {offlineSummary ? (
            <div className="mt-4 border-t pt-3 border-[var(--travel-border)]" data-testid="offline-cache-status">
              <p className="flex items-center gap-2 text-sm font-semibold text-[var(--travel-muted-ink)]">
                <Icon name="checkCircle" size={16} className="shrink-0 text-emerald-500" />
                離線資料已儲存至 {new Date(offlineSummary.cachedAt).toLocaleString(undefined, {
                  month: 'numeric',
                  day: 'numeric',
                  hour: '2-digit',
                  minute: '2-digit',
                })}
              </p>
            </div>
          ) : null}
        </>
      )}
    </>
  );

  return (
    <article
      data-testid="trip-card"
      data-room-id={roomId}
      data-access-role={role || undefined}
      data-access-status={isDeleting ? 'deleting' : isUnavailable ? 'unavailable' : 'ready'}
      onClick={canOpen ? onOpen : undefined}
      style={{ '--trip-color': cardColor }}
      className={`group lobby-card transition-[box-shadow,transform,border-color] duration-200 focus-within:ring-2 focus-within:ring-blue-500/40 ${canOpen ? 'cursor-pointer motion-safe:hover:-translate-y-0.5 hover:border-blue-400' : 'cursor-default'} border-[var(--travel-border)]`}
    >
      <div className="p-3.5">
      {canOpen ? (
        <button
          type="button"
          onClick={(event) => {
            event.stopPropagation();
            onOpen(event);
          }}
          aria-label={`開啟旅程：${title}`}
          className="block w-full rounded-2xl text-left"
        >
          {cardContent}
        </button>
      ) : (
        <div className="w-full rounded-2xl text-left">
          {cardContent}
        </div>
      )}
      <div className="mt-2 flex flex-wrap items-center justify-between gap-1">
        <div className="flex min-w-0 flex-wrap items-center gap-2">
          {trip?.transport ? <span className="text-xs font-semibold text-[var(--travel-muted-ink)]">{trip.transport}</span> : null}
          {role ? (
            <span
              data-testid="trip-role-badge"
              className="inline-flex items-center whitespace-nowrap rounded-lg px-2 py-1 text-xs font-bold"
            >
              {isOwner ? '你是擁有者' : '共同編輯'}
            </span>
          ) : null}
        </div>
        <div className="flex shrink-0 flex-wrap justify-end gap-2">
          {onEdit && !isDeleting ? (
            <button
              type="button"
              aria-label={`編輯 ${title}`}
              title="編輯旅程"
              onClick={(event) => {
                event.stopPropagation();
                onEdit(event);
              }}
              className="flex h-11 w-11 items-center justify-center rounded-xl transition-colors hover:bg-blue-500/15 hover:text-blue-500 text-[var(--travel-muted-ink)]"
            >
              <Icon name="edit" />
              <span className="sr-only">⚙️ 編輯</span>
            </button>
          ) : null}
          {onDelete && isOwner && !isUnavailable ? (
            <button
              type="button"
              data-testid="delete-trip-action"
              aria-label={isDeleting ? `繼續刪除旅程：${title}` : `永久刪除旅程：${title}`}
              title={isDeleting ? '繼續刪除整趟旅程' : '永久刪除整趟旅程'}
              onClick={(event) => {
                event.stopPropagation();
                onDelete(event);
              }}
              className="flex h-11 w-11 items-center justify-center rounded-xl transition-colors hover:bg-red-500/15 hover:text-red-500 text-[var(--travel-muted-ink)]"
            >
              <Icon name="trash" />
            </button>
          ) : null}
          {onRetry && isUnavailable ? (
            <button
              type="button"
              data-testid="retry-trip-load-action"
              aria-label={`重新載入旅程：${title}`}
              title="重新載入旅程"
              onClick={(event) => {
                event.stopPropagation();
                onRetry(event);
              }}
              className="flex h-11 w-11 items-center justify-center rounded-xl transition-colors hover:bg-blue-500/15 hover:text-blue-500 text-[var(--travel-muted-ink)]"
            >
              <Icon name="reset" />
            </button>
          ) : null}
          {onHide && !isDeleting ? (
            <button
              type="button"
              data-testid="hide-trip-action"
              aria-label={`從這台裝置隱藏旅程：${title}`}
              title="從這台裝置隱藏"
              onClick={(event) => {
                event.stopPropagation();
                onHide(event);
              }}
              className="flex h-11 w-11 items-center justify-center rounded-xl transition-colors hover:bg-slate-500/15 text-[var(--travel-muted-ink)]"
            >
              <Icon name="eyeOff" />
            </button>
          ) : null}
          {onRemove ? (
            <button
              type="button"
              data-testid="remove-example-trip"
              aria-label="從大廳移除"
              title="從大廳移除"
              onClick={(event) => {
                event.stopPropagation();
                onRemove(event);
              }}
              className="flex h-11 w-11 items-center justify-center rounded-xl transition-colors hover:bg-red-500/15 hover:text-red-500 text-[var(--travel-muted-ink)]"
            >
              <Icon name="trash" />
              <span className="sr-only">從大廳移除</span>
            </button>
          ) : null}
          {onReset ? (
            <button
              type="button"
              data-testid="reset-example-trip"
              aria-label="恢復原始內容"
              title="恢復原始內容"
              onClick={(event) => {
                event.stopPropagation();
                onReset(event);
              }}
              className="flex h-11 w-11 items-center justify-center rounded-xl transition-colors hover:bg-blue-500/15 hover:text-blue-500 text-[var(--travel-muted-ink)]"
            >
              <Icon name="reset" />
              <span className="sr-only">恢復原始內容</span>
            </button>
          ) : null}
        </div>
      </div>

      {onArchive && !isDeleting && !isUnavailable ? (
        <button type="button" data-testid="archive-trip-action" onClick={(event) => { event.stopPropagation(); onArchive(); }} className="mt-2 inline-flex min-h-11 w-full items-center justify-center gap-2 rounded-xl bg-[var(--travel-wash)] px-3 text-sm font-bold text-[var(--travel-link)] hover:brightness-95">
          <Icon name="book" size={17} />{archiveLabel}
        </button>
      ) : null}
      {isDeleting ? (
        <div className="mt-4 rounded-2xl border border-red-500/30 bg-red-500/10 px-3 py-2.5 text-sm font-bold text-red-700 dark:text-red-200" role="status">
          正在清除雲端資料；若長時間沒有完成，可使用上方按鈕重新送出要求。
        </div>
      ) : null}
      </div>
    </article>
  );
}
