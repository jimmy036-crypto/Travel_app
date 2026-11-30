import { useId } from 'react';

import { parseDateOnlyLocal } from '../../helpers.js';
import { LobbyTripStatusVisual } from './LobbyTripStatusVisual.jsx';

const THEME_CLASSES = {
  light: {
    label: 'text-blue-700',
    text: 'text-slate-950',
    subText: 'text-slate-600',
    surface: 'border-blue-200/70 bg-gradient-to-br from-blue-50/80 via-cyan-50/55 to-indigo-100/65',
    divider: 'border-blue-200/60',
    chevron: 'border-blue-200/80 bg-white/75 text-blue-700 shadow-sm',
    focusOffset: 'focus-visible:ring-offset-white',
  },
  dark: {
    label: 'text-cyan-300',
    text: 'text-white',
    subText: 'text-slate-300',
    surface: 'border-blue-300/20 bg-gradient-to-br from-slate-950/70 via-blue-950/45 to-indigo-950/55',
    divider: 'border-white/10',
    chevron: 'border-white/15 bg-slate-950/65 text-cyan-300 shadow-sm',
    focusOffset: 'focus-visible:ring-offset-slate-950',
  },
};

const WEEKDAYS = ['日', '一', '二', '三', '四', '五', '六'];

function formatShortDate(value) {
  const date = parseDateOnlyLocal(value);
  if (!date) return '';
  return `${date.getMonth() + 1}/${date.getDate()}（${WEEKDAYS[date.getDay()]}）`;
}

function formatDateRange(startDate, endDate) {
  const start = String(startDate || '').replace(/-/g, '/');
  const end = String(endDate || '').replace(/-/g, '/');
  return `${start} 至 ${end}`;
}

function getTimingCopy(summary) {
  if (summary.timing === 'ongoing') {
    const currentDay = Math.min(
      Math.max(Number(summary.currentDay) || 1, 1),
      Math.max(Number(summary.durationDays) || 1, 1),
    );
    return {
      label: '旅途中',
      meta: currentDay > 1 ? `${formatShortDate(summary.endDate)}返程` : '',
      accessibleStatus: `目前是第 ${currentDay} 天`,
    };
  }

  const daysUntil = Math.max(Number(summary.daysUntil) || 0, 0);
  const countdown = daysUntil === 0
    ? '今天出發'
    : daysUntil === 1
      ? '明天出發'
      : `${daysUntil} 天後`;

  return {
    label: '下一趟旅程',
    meta: '',
    accessibleStatus: countdown,
  };
}

function RoutePlaneIcon() {
  return (
    <svg
      aria-hidden="true"
      viewBox="0 0 20 20"
      className="lobby-plane-arrive h-3.5 w-3.5 shrink-0"
      fill="none"
    >
      <path
        d="m3 10 13-5-4.5 10-2.3-3.8L3 10Z"
        fill="currentColor"
        opacity="0.92"
      />
      <path
        d="m9.2 11.2 2.3 3.8"
        stroke="currentColor"
        strokeWidth="1.4"
        strokeLinecap="round"
      />
    </svg>
  );
}

function SummaryContent({ mode, summary }) {
  const theme = THEME_CLASSES[mode];
  const timing = getTimingCopy(summary);
  return (
    <div className="flex min-w-0 flex-1 flex-col justify-center gap-0.5 text-left">
      <span className={`flex min-w-0 items-center gap-1 text-xs font-extrabold leading-tight tracking-wide ${theme.label}`}>
        <RoutePlaneIcon />
        {timing.label}
      </span>
      <span className={`line-clamp-2 [overflow-wrap:anywhere] text-base font-black leading-tight ${theme.text}`}>
        {summary.title}
      </span>
      {timing.meta ? <span className={`truncate text-xs font-bold leading-snug ${theme.subText}`}>
        {timing.meta}
      </span> : null}
    </div>
  );
}

function SummaryChevron({ mode }) {
  return (
    <span
      aria-hidden="true"
      data-testid="lobby-next-trip-summary-chevron"
      className={`pointer-events-none inline-flex h-8 w-8 shrink-0 items-center justify-center rounded-xl border transition-transform duration-200 group-hover:translate-x-0.5 ${THEME_CLASSES[mode].chevron}`}
    >
      <svg viewBox="0 0 24 24" className="h-4 w-4" fill="none" stroke="currentColor" strokeWidth="2.5">
        <path d="m9 18 6-6-6-6" strokeLinecap="round" strokeLinejoin="round" />
      </svg>
    </span>
  );
}

export function LobbyNextTripSummary({
  mode = 'light',
  summary = null,
  onOpen,
}) {
  const descriptionId = useId();
  const resolvedMode = mode === 'dark' ? 'dark' : 'light';
  const theme = THEME_CLASSES[resolvedMode];
  if (!summary) return null;
  const hasAction = typeof onOpen === 'function';

  const sharedContent = (
    <div className="grid w-full">
      <div
        data-testid="lobby-next-trip-summary-info"
        className="relative z-10 flex min-w-0 items-center gap-3 px-3 py-2 md:px-4"
      >
        <SummaryContent mode={resolvedMode} summary={summary} />
        {hasAction ? <SummaryChevron mode={resolvedMode} /> : null}
      </div>
      <div
        data-testid="lobby-next-trip-summary-visual-region"
        aria-hidden="true"
        className={`pointer-events-none relative overflow-hidden border-t ${theme.divider}`}
      >
        <LobbyTripStatusVisual mode={resolvedMode} summary={summary} />
      </div>
    </div>
  );

  if (!hasAction) {
    return (
      <div
        data-testid="lobby-next-trip-summary"
        data-mode={resolvedMode}
        data-state={summary.timing}
        className={`relative isolate min-w-0 w-full select-none overflow-hidden rounded-2xl border ${theme.surface}`}
      >
        {sharedContent}
      </div>
    );
  }

  const timing = getTimingCopy(summary);
  const actionLabel = summary.timing === 'ongoing'
    ? `開啟目前旅程：${summary.title}`
    : `開啟下一趟旅程：${summary.title}`;
  const accessibleDescription = `${summary.destination}，${formatDateRange(summary.startDate, summary.endDate)}，共 ${summary.durationDays} 天，${timing.accessibleStatus}。`;

  return (
    <button
      type="button"
      data-testid="lobby-next-trip-summary"
      data-mode={resolvedMode}
      data-state={summary.timing}
      data-room-id={summary.roomId}
      aria-label={actionLabel}
      aria-describedby={descriptionId}
      onClick={onOpen}
      className={`group relative isolate min-w-0 w-full touch-manipulation select-none overflow-hidden rounded-2xl border text-left transition-transform duration-200 hover:-translate-y-0.5 active:translate-y-0 active:scale-[0.99] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-blue-500 focus-visible:ring-offset-2 ${theme.surface} ${theme.focusOffset}`}
    >
      {sharedContent}
      <span id={descriptionId} className="sr-only">
        {accessibleDescription}
      </span>
    </button>
  );
}

export default LobbyNextTripSummary;
