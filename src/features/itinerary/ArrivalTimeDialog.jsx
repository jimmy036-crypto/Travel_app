import React, { useState } from 'react';
import { ResponsiveBottomSheet } from '../../components/ResponsiveBottomSheet.jsx';
import { Button } from '../../components/ui/Button.jsx';
import { Icon } from '../../components/ui/Icon.jsx';
import { hoursWarning, lateWarning } from './dayPace.js';
import { DEFAULT_TRAVEL_MINUTES, isValidClockTime, previewArrivalTimes, sameSchedule } from './itineraryCalculations.js';

export function ScheduleButton({ dayId, onOpen }) {
  return <button
    type="button"
    aria-label={`調整 ${dayId} 抵達時間`}
    aria-haspopup="dialog"
    title="預覽並調整抵達時間"
    onClick={(event) => { event.stopPropagation(); onOpen(dayId); }}
    className="export-hide inline-flex min-h-[44px] shrink-0 items-center justify-center gap-1 rounded-xl bg-(--travel-brand-600) px-2.5 text-sm font-bold text-white transition-colors hover:bg-(--travel-brand-700) md:min-h-9 md:text-xs"
  >
    <Icon name="clock" size={16} />排時間
  </button>;
}

export function ArrivalTimeDialog({ preview, currentItems = [], t, onClose, onApply }) {
  const { dayId, items, durations } = preview;
  const [kept, setKept] = useState(() => new Set());
  const proposed = previewArrivalTimes(items, durations, 0, kept);
  const stale = !sameSchedule(items, currentItems);
  const changes = proposed.items.filter((item, index) => item.time !== items[index].time).length;
  const toggleKeep = (index) => {
    const next = new Set(kept);
    if (next.has(index)) next.delete(index);
    else next.add(index);
    setKept(next);
  };

  return <ResponsiveBottomSheet onClose={onClose} labelledBy="arrival-title" initialFocusSelector="#arrival-title"
    panelClassName={`${t.modalBg} ${t.mainText} ${t.cardBorder}`}>
    <div className="min-h-0 overflow-y-auto overscroll-contain px-[16px]">
      <header className="pt-[18px] pb-[12px]">
        <h2 tabIndex={-1} id="arrival-title" className="text-lg font-bold outline-none">調整抵達時間</h2>
        <p className={`mt-1 text-sm leading-5 ${t.subText}`}>{dayId} · 勾選「保留」只套用這次。固定預約請在景點編輯中鎖定。</p>
      </header>
      {stale ? <p role="alert" className="py-3">行程已更新，請關閉後重新預覽。</p> : <>
        {proposed.error === 'MISSING_TIME' && <p role="alert" className="py-3">請先設定第一站和固定預約的抵達時間。</p>}
        {proposed.error === 'OVERNIGHT' && <p role="alert" className="py-3">預計抵達時間會跨日，請調整停留或車程後再試。</p>}
        {proposed.estimated > 0 && <p role="status" className={`mb-2 rounded-xl border p-3 text-sm ${t.cardBorder} ${t.cardBg}`}>
          {proposed.estimated} 段車程暫無估算，每段先用 {DEFAULT_TRAVEL_MINUTES} 分鐘試排。
        </p>}
        <ol>
          {items.map((item, index) => {
            const name = item.customName || item.name;
            const nextTime = proposed.items[index].time;
            const conflict = proposed.conflicts.find((entry) => entry.index === index);
            const hours = hoursWarning(proposed.items[index]);
            return <li key={item.id} className={`flex min-h-16 items-center justify-between gap-[12px] border-t py-2 ${t.cardBorder}`}>
              <div className="min-w-0">
                <p className="text-sm font-bold [overflow-wrap:anywhere]">{name}</p>
                <p className="text-sm tabular-nums">
                  <span className={t.subText}>{item.time || '未設定'}</span>
                  {nextTime !== item.time && <strong className="inline-block whitespace-nowrap text-(--travel-link)"> → {nextTime}</strong>}
                </p>
                {conflict && <p className="text-xs leading-5 text-(--travel-rust)">{lateWarning(conflict)}</p>}
                {hours && <p className="text-xs leading-5 text-(--travel-rust)">{hours}</p>}
              </div>
              {item.timeLocked
                ? <span className="shrink-0 text-xs font-bold text-(--travel-link)">已鎖定</span>
                : index === 0 ? <span className={`text-xs font-bold ${t.subText}`}>起點</span> :
                isValidClockTime(item.time) && <label className="flex min-h-11 shrink-0 cursor-pointer items-center gap-2 text-sm">
                  <input type="checkbox" className="size-5 accent-(--travel-brand-600)" checked={kept.has(index)}
                    aria-label={`保留${name}的抵達時間`} onChange={() => toggleKeep(index)} />保留
                </label>}
            </li>;
          })}
        </ol>
      </>}
    </div>
    <footer className={`flex shrink-0 flex-wrap items-center justify-end gap-[8px] border-t p-[14px] [&>button]:px-[12px] ${t.cardBorder}`}>
      {!stale && !proposed.error && <span role="status" className="mr-auto text-sm font-semibold text-(--travel-link)">{changes ? `將調整 ${changes} 站` : '時間沒有變動'}</span>}
      <Button variant="ghost" onClick={onClose}>取消</Button>
      <Button variant="primary" disabled={stale || !!proposed.error || !changes} onClick={() => onApply(proposed.items.map((item) => item.time))}>套用時間</Button>
    </footer>
  </ResponsiveBottomSheet>;
}
