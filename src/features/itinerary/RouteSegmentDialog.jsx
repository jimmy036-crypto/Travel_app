import React, { useState } from 'react';
import { ResponsiveBottomSheet } from '../../components/ResponsiveBottomSheet.jsx';
import { Button } from '../../components/ui/Button.jsx';
import { initialSegment, segmentIssue, stopName } from './dayPace.js';
import { sameSchedule } from './itineraryCalculations.js';

export function RouteSegmentDialog({ dayId, currentItems, onClose, onAnalyze, t }) {
  const [items] = useState(currentItems);
  const [{ start, end }, setSelection] = useState(() => initialSegment(items));
  const stale = !sameSchedule(items, currentItems);
  const issue = stale ? '行程已變更，請重新選擇。' : segmentIssue(items.slice(start, end + 1));
  return <div className="fixed inset-0 z-[10100]">
    <ResponsiveBottomSheet labelledBy="segment-title" initialFocusSelector="#segment-title" onClose={onClose}
      panelClassName={`${t.modalBg} ${t.mainText} ${t.cardBorder}`}>
      <div className="min-h-0 space-y-4 overflow-y-auto p-5">
        <header>
          <h2 tabIndex={-1} id="segment-title" className="text-lg font-bold outline-none">分段排路線</h2>
          <p className={`mt-1 text-sm ${t.subText}`}>{dayId} · 只調整起點和終點之間的景點。已鎖定的站點和自訂交通會保留。</p>
        </header>
        {['起點', '終點'].map((label, field) => <label key={label} className="block text-sm font-semibold">
          {label}
          <select className={`mt-1 block min-h-11 w-full truncate rounded-xl border px-2 text-base ${t.cardBorder} ${t.cardBg}`}
            value={field ? end : start} disabled={stale} aria-label={`區段${label}`}
            onChange={(event) => {
              const value = Number(event.target.value);
              setSelection(field ? { start: Math.min(start, value - 3), end: value }
                : { start: value, end: Math.max(end, value + 3) });
            }}>
            {items.map((item, index) => <option key={item.id} value={index} disabled={field ? index < 3 : index > items.length - 4}>
              {index + 1}. {stopName(item)}{item.timeLocked ? '（已鎖定）' : ''}
            </option>)}
          </select>
        </label>)}
        {issue && <p role="alert" className="text-sm text-(--travel-rust)">{issue}</p>}
      </div>
      <footer className={`flex shrink-0 justify-end gap-2 border-t p-4 ${t.cardBorder}`}>
        <Button variant="ghost" onClick={onClose}>取消</Button>
        <Button variant="primary" disabled={Boolean(issue)} onClick={() => onAnalyze(dayId, { start, end })}>預覽路線</Button>
      </footer>
    </ResponsiveBottomSheet>
  </div>;
}
