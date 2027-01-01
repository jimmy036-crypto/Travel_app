import React, { useState } from 'react';
import { ResponsiveBottomSheet } from '../../components/ResponsiveBottomSheet.jsx';
import { Icon } from '../../components/ui/Icon.jsx';
import { Button } from '../../components/ui/Button.jsx';
import { getDayDisplay } from '../../helpers.js';
import { DEFAULT_TRAVEL_MINUTES } from './itineraryCalculations.js';
import { detourHints, stopName, summarizeDay } from './dayPace.js';

function duration(total) {
  const n = Math.round(total);
  return n >= 60 ? `${Math.floor(n / 60)} 時${n % 60 ? ` ${n % 60} 分` : ''}` : `${n} 分`;
}

export function DayPace({ dayId, itinerary, durations, startDate, onChooseRoute, t }) {
  const [open, setOpen] = useState(false);
  const items = itinerary[dayId] || [];
  if (!items.length) return null;
  const day = summarizeDay(items, durations);
  const concern = day.warnings.length || day.pace === '較緊湊';
  const hints = open ? detourHints(itinerary, dayId, startDate) : [];
  const date = getDayDisplay(dayId, startDate);
  return <>
    <button type="button" aria-haspopup="dialog" data-testid="day-pace" aria-label={`查看 ${dayId} 行程負擔，${day.pace}`}
      onClick={() => setOpen(true)}
      className={`export-hide flex min-h-11 w-full shrink-0 items-center justify-between gap-2 border-b px-4 text-xs font-semibold tabular-nums ${t.cardBorder} ${t.subText}`}>
      <span className="flex items-center gap-1.5"><Icon name="clock" size={15} />
        {items.length} 站 · 交通{day.estimated ? '約 ' : ' '}{duration(day.travel)}
      </span>
      <span className={`flex items-center gap-1 ${concern ? 'text-(--travel-rust)' : 'text-(--travel-link)'}`}>
        {day.warnings.length ? `${day.warnings.length} 項提醒` : day.pace}
        <Icon name="chevronRight" size={15} />
      </span>
    </button>
    {open && <div className="fixed inset-0 z-[10100]">
      <ResponsiveBottomSheet labelledBy="day-pace-title" initialFocusSelector="#day-pace-title" onClose={() => setOpen(false)}
        panelClassName={`${t.modalBg} ${t.mainText} ${t.cardBorder}`}>
        <div className="min-h-0 space-y-4 overflow-y-auto p-5">
          <h2 id="day-pace-title" tabIndex={-1} className="text-lg font-bold outline-none">{date.dateStr || date.title} 行程負擔</h2>
          <dl className="space-y-2 text-sm tabular-nums">
            {[['景點停留', day.stay], ['交通', day.travel], ['預留緩衝', day.buffer], ['站間空檔', day.free]].map(([label, value]) =>
              <div key={label} className="flex justify-between gap-2"><dt className={t.subText}>{label}</dt><dd className="font-bold">{duration(value)}</dd></div>)}
            <div className={`flex justify-between gap-2 border-t pt-3 font-bold ${t.cardBorder}`}>
              <dt>{items.length} 站 · {day.pace}</dt><dd>合計占用 {duration(day.occupied)}</dd>
            </div>
          </dl>
          {(day.estimated > 0 || day.untimed > 0) && <p className={`text-xs ${t.subText}`}>
            {day.estimated > 0 && `${day.estimated} 段車程暫用 ${DEFAULT_TRAVEL_MINUTES} 分鐘估算。`}
            {day.untimed > 0 && `${day.untimed} 站尚未排時間，未計入站間空檔。`}
          </p>}
          {day.warnings.length > 0 && <ul className="space-y-2 text-sm leading-6 text-(--travel-rust)">
            {day.warnings.map(({ index, text }) => <li key={`${index}:${text}`} className="[overflow-wrap:anywhere]">
              <strong>{stopName(items[index])}</strong> · {text}
            </li>)}
          </ul>}
          {hints.length > 0 && <section className="space-y-2 text-sm leading-6">
            <h3 className="font-bold">繞路提醒</h3>
            {hints.map(({ index, extra, near }) => <p key={index} className="[overflow-wrap:anywhere]">
              經「{stopName(items[index])}」多繞約 {(extra / 1000).toFixed(1)} 公里。
              {near && `靠近 ${near}，可考慮同一天去。`}
            </p>)}
            <p className={`text-xs ${t.subText}`}>依直線距離比較，實際車程請以導航為準。</p>
          </section>}
        </div>
        <footer className={`flex shrink-0 justify-end gap-2 border-t p-4 ${t.cardBorder}`}>
          <Button variant="ghost" onClick={() => setOpen(false)}>關閉</Button>
          {items.length >= 4 && <Button variant="primary" onClick={() => { setOpen(false); onChooseRoute(dayId); }}>分段排路線</Button>}
        </footer>
      </ResponsiveBottomSheet>
    </div>}
  </>;
}
