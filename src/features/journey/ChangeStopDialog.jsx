import React, { useState } from 'react';
import { ResponsiveBottomSheet } from '../../components/ResponsiveBottomSheet.jsx';
import { Button } from '../../components/ui/Button.jsx';
import { previewDelay, sameSchedule } from '../itinerary/itineraryCalculations.js';
import { scheduledPlace } from '../places/plannerModel.js';
import { moveStop, stopName } from './journeyModel.js';

export function ChangeStopDialog({ action, itinerary, dayId, durations, days, planner, journey, onClose, t, canEdit }) {
  const { item, type } = action;
  const [original] = useState(itinerary);
  const [delay, setDelay] = useState(15);
  const [position, setPosition] = useState(null);
  const [alternate, setAlternate] = useState('');
  const [saving, setSaving] = useState(false);
  const [note, setNote] = useState(journey.records[item.id]?.note || '');
  const items = original[dayId];
  const index = items.findIndex(stop => stop.id === item.id);
  const tomorrow = days[days.indexOf(dayId) + 1];
  const target = original[tomorrow] || [];
  const alternative = planner.pending.find(entry => entry.id === alternate && !entry.timeLocked);
  const preview = type === 'delay' ? previewDelay(items, durations, index, delay) : null;
  const stale = !sameSchedule(items, itinerary[dayId] || []) || index < 0
    || (type === 'move' && (!tomorrow || !sameSchedule(target, itinerary[tomorrow] || [])));
  const changes = preview?.items.filter((stop, i) => stop.time !== items[i].time);
  const blocked = !canEdit || stale || saving || (type !== 'delay' && item.timeLocked);
  const save = async () => {
    if (blocked) return;
    setSaving(true);
    try {
      if (type === 'swap' && alternative) {
        const updated = [...itinerary[dayId]];
        updated[index] = { ...scheduledPlace(alternative, alternative.id), time: item.time || '' };
        if (await planner.swap(itinerary[dayId][index], alternative, { ...itinerary, [dayId]: updated })) onClose(true);
      } else {
        const next = type === 'move' ? moveStop(itinerary, dayId, item.id, tomorrow, position ?? target.length)
          : { ...itinerary, [dayId]: itinerary[dayId].map((entry, i) => entry.time === preview.items[i].time
            ? entry : { ...entry, time: preview.items[i].time }) };
        if (next && await planner.applyItinerary(next)) onClose(true);
      }
    } finally { setSaving(false); }
  };
  return <ResponsiveBottomSheet labelledBy="change-stop-title" onClose={() => { if (!saving) onClose(); }} panelClassName={t.modalBg}>
    <div className={`journey-sheet ${t.mainText}`}>
      <div className="journey-row">
        <h2 id="change-stop-title">{{ delay: '延長停留', move: '移到明天', swap: '改去備案', note: '記下這一站' }[type]}</h2>
        <Button disabled={saving} onClick={() => onClose()}>取消</Button>
      </div>
      <strong>{stopName(item)} {item.time}</strong>
      {stale ? <p role="alert">行程已更新，請重新開啟確認。</p> : <>
        {type === 'note' && <>
          <label>個人筆記<textarea rows={4} value={note} maxLength={800} onChange={e => setNote(e.target.value)} placeholder="最想留住的片刻…" /></label>
          <Button variant="primary" onClick={() => { if (journey.update(item, { note: note.trim() })) onClose(); }}>儲存到本機</Button>
        </>}
        {type === 'delay' && <>
          <div className="journey-actions">{[15, 30, 60].map(n =>
            <button key={n} aria-pressed={n === delay} onClick={() => setDelay(n)}>＋{n} 分</button>)}</div>
          <p className={t.subText}>只試排後續行程，到下一個固定預約為止。</p>
          {preview.error ? <p role="alert">{preview.error === 'OVERNIGHT' ? '會跨日，請手動安排。' : '請先設定抵達時間，或只記錄延誤。'}</p> :
            <div>{preview.items.slice(index + 1).map((stop, i) => {
              const before = items[index + 1 + i].time;
              return <div key={stop.id} className="journey-preview"><span>{stopName(stop)}</span>
                <strong>{before || '未設定'}{stop.timeLocked ? ' 固定' : stop.time !== before ? ` → ${stop.time}` : ' 不變'}</strong></div>;
            })}</div>}
          {preview.estimated > 0 && <p className={t.subText}>{preview.estimated} 段車程為暫估</p>}
          {preview.conflicts.map(c => <p role="alert" key={c.index}>{stopName(items[c.index])} 可能晚到 {c.lateMinutes} 分鐘，預約時間不變。</p>)}
          <Button onClick={() => { if (journey.update(item, { delay })) onClose(); }} disabled={saving}>只記錄延長 {delay} 分鐘</Button>
          {changes.length > 0 && !preview.error &&
            <Button variant="primary" disabled={blocked} loading={saving} onClick={save}>確認調整 {changes.length} 站時間</Button>}
        </>}
        {type === 'move' && <>
          <label>插入 {tomorrow} 的位置<select value={position ?? target.length} onChange={e => setPosition(Number(e.target.value))}>
            {target.map((stop, i) => <option key={stop.id} value={i}>{stopName(stop)} 之前</option>)}
            <option value={target.length}>最後一站</option>
          </select></label>
          <p>保留原訂時間，不會重排其他站。</p>
          <Button variant="primary" disabled={blocked} loading={saving} onClick={save}>確認移到明天</Button>
        </>}
        {type === 'swap' && <>
          <label>從待安排選擇<select value={alternate} onChange={e => setAlternate(e.target.value)}>
            <option value="">請選擇備案</option>
            {planner.pending.filter(entry => !entry.timeLocked).sort((a,b) => Number(!!b.indoor) - Number(!!a.indoor)).map(entry =>
              <option key={entry.id} value={entry.id}>{entry.indoor ? '室內 · ' : ''}{stopName(entry)}</option>)}
          </select></label>
          <p>原景點會放回待安排。備案沿用原時段，其他站時間不變。</p>
          <Button variant="primary" disabled={blocked || !alternative} loading={saving} onClick={save}>確認替換景點</Button>
        </>}
        {type !== 'note' && !canEdit && <p role="status">連線並同步後才可修改共同行程。</p>}
      </>}
    </div>
  </ResponsiveBottomSheet>;
}
