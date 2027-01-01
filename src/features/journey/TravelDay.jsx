import React, { useState } from 'react';
import { Icon } from '../../components/ui/Icon.jsx';
import { Button } from '../../components/ui/Button.jsx';
import { legTiming } from '../itinerary/itineraryCalculations.js';
import { TodayTickets } from '../tickets/TodayTickets.jsx';
import { currentIndex, minutes, navigationUrl, stopName, tripClock } from './journeyModel.js';
import { ChangeStopDialog } from './ChangeStopDialog.jsx';
import { ParkingNote } from './ParkingNote.jsx';

function Directions({ item }) {
  const parking = item.parkingPlan;
  const walk = navigationUrl(item, true);
  const target = navigationUrl(item);
  const lot = parking && navigationUrl(parking);
  return <div className="journey-actions">
    {lot && <a className="journey-link" target="_blank" rel="noreferrer" href={lot}>
      <Icon name="car" size={17} />導航至停車場</a>}
    {target && (!lot || item.navigationUrl) && <a className="journey-link" target="_blank" rel="noreferrer" href={target}>
      <Icon name="location" size={17} />{lot ? '指定導航' : '開始導航'}</a>}
    {lot && walk && <a target="_blank" rel="noreferrer" href={walk}>步行至景點{parking.walkingMinutes ? ` · ${parking.walkingMinutes} 分` : ''}</a>}
  </div>;
}

const statusLabel = { arrived: '停留中', done: '已到訪', skipped: '已跳過' };

export function TravelDay({ journey, itinerary, dayId, days, durations, t, planner, onExpense, onEdit, onView, onPlan, onJournal, canEdit, ticketProps, weather }) {
  const [selected, select] = useState(null);
  const [action, setAction] = useState(null);
  const { clock, records, update, parking, remaining } = journey;
  const items = itinerary[dayId];
  const isToday = dayId === clock.today;
  const manual = items.findIndex(entry => entry.id === selected);
  const index = manual >= 0 ? manual : currentIndex(items, records, isToday ? clock.time : '');
  const item = items[index];
  const progress = records[item?.id] || {};
  const active = progress.status === 'arrived';
  const closed = ['skipped', 'done'].includes(progress.status);
  const next = item && items.slice(index + 1).find(entry => !records[entry.id]?.status);
  const leg = next && legTiming([item, next], [next === items[index + 1] ? durations?.[index] : null], 0);
  const left = isToday && leg?.latestDeparture ? minutes(leg.latestDeparture) - minutes(clock.time) : null;
  const mark = status => {
    const now = Date.now();
    const { time } = tripClock(now, journey.timeZone);
    const data = status === 'arrived' ? { status, arrival: time, started: now } :
      status === 'done' ? { status, departure: time, duration: Math.max(0, Math.round((now - progress.started) / 60000)) } : { status };
    if (update(item, data)) select(status === 'arrived' ? item.id : next?.id ?? null);
  };
  const open = type => setAction({ item, type });
  const tomorrow = days[days.indexOf(dayId) + 1];
  const arrived = items.find(entry => records[entry.id]?.status === 'arrived');
  return <section className={`journey-page ${t.mainText}`} aria-label="旅行中" data-testid="travel-day">
    <div className="journey-row">
      <strong>{isToday ? `現在 ${clock.time}` : `${dayId} · 非今天`}</strong>
      <button className="journey-text" onClick={() => open('parking')}><Icon name="car" size={17} />
        {parking ? '我的車位' : '記停車位'}{remaining != null && (remaining > 0 ? ` · ${remaining} 分` : ' · 計時已到')}</button>
    </div>
    {remaining != null && remaining <= 10 && <p role="status" className="journey-warning">
      {remaining <= 0 ? '停車時間已到' : `停車計時剩 ${remaining} 分鐘`} {parking.note}</p>}
    <TodayTickets {...ticketProps} dayId={dayId} placeId={item?.id} />
    {item ? <>
      <div className="journey-current">
        <div className="journey-row">
          <span>{item.time || '未排時間'}{item.timeLocked && ' · 固定'}{active && ` · ${progress.arrival} 已抵達`}
            {closed && ` · ${statusLabel[progress.status]}`}</span>
          <button onClick={() => onView(item, dayId)}>查看詳情 <Icon name="chevronRight" size={16} /></button>
        </div>
        <h2>{stopName(item)}</h2>
        {item.address && <p>{item.address}</p>}
        {progress.delay > 0 && <p>個人紀錄 · 延長 {progress.delay} 分鐘</p>}
        {active && <p role="status">已停留 {Math.max(0, Math.floor((journey.now - progress.started) / 60000))} 分鐘</p>}
        {!closed && <div className="journey-actions">
          {active ? <Button variant="primary" onClick={() => mark('done')}>結束停留</Button> :
            arrived ? <Button onClick={() => select(arrived.id)}>回到停留中的景點</Button> :
              <Button variant="primary" onClick={() => mark('arrived')}>我已抵達</Button>}
          {next && <Button onClick={() => open('delay')}>延長停留</Button>}
          {!active && !item.timeLocked && <Button variant="ghost" onClick={() => mark('skipped')}>跳過</Button>}
          {!active && item.timeLocked && <Button variant="ghost" onClick={() => mark('skipped')}>個人跳過</Button>}
        </div>}
        {!active && !closed && <Directions item={item} />}
        {next && <div className="journey-next">
          <div className="journey-row"><strong>下一站 · {next.time || '未排時間'}{next.timeLocked && ' 固定'}</strong>
            <span>{leg.estimated ? '暫估' : '交通'} {leg.travel} 分{leg.buffer > 0 && ` ＋ 緩衝 ${leg.buffer} 分`}</span>
          </div>
          <h3>{stopName(next)}</h3>
          {leg.latestDeparture && <p className={left != null && left < 0 ? 'journey-warning' : ''}>
            建議 {leg.latestDeparture} 前出發{left != null && (left > 0 ? ` · 還有 ${left} 分鐘` : left === 0 ? ' · 現在出發' : ` · 可能晚到 ${-left} 分鐘`)}</p>}
          {(active || closed) && <Directions item={next} />}
        </div>}
      </div>
      <div className="journey-actions">
        <button onClick={() => onExpense(item)}><Icon name="plus" size={16} />快速記帳</button>
        <button onClick={() => open('note')}><Icon name="book" size={16} />記一筆</button>
        <button onClick={() => onEdit(item)}>照片與編輯</button>
      </div>
      {progress.note && <p className="journey-note">{progress.note}</p>}
      {!active && !closed && !item.timeLocked && <div className="journey-actions">
        {tomorrow && <button onClick={() => open('move')}>移到明天</button>}
        {planner.pending.some(entry => !entry.timeLocked) &&
          <button onClick={() => open('swap')}>{weather?.rain >= 50 ? '可能下雨 · ' : ''}改去備案</button>}
      </div>}
      {progress.status && <button className="journey-text" onClick={() => {
        if (update(item, { status: '', arrival: '', departure: '', started: null, duration: null })) select(item.id);
      }}>復原此站狀態</button>}
    </> : <div className="journey-current"><h2>{items.length ? '這一天走完了' : '這一天還沒安排行程'}</h2>
      {items.length ? <Button variant="primary" onClick={onJournal}>回顧旅程</Button> : <Button onClick={onPlan}>前往規劃</Button>}
    </div>}
    {items.length > 0 && <div><h3>當天行程</h3>{items.map(stop => <button key={stop.id} className="journey-stop"
      aria-pressed={stop.id === item?.id} onClick={e => { select(stop.id); e.currentTarget.closest('section')?.scrollTo({ top: 0 }); }}>
      <span>{stop.time || '—'}</span><strong>{stopName(stop)}</strong>
      <span>{statusLabel[records[stop.id]?.status] || (stop.timeLocked ? '固定' : '')}<Icon name="chevronRight" size={16} /></span>
    </button>)}</div>}
    {action?.type === 'parking' ? <ParkingNote journey={journey} plan={item?.parkingPlan || next?.parkingPlan} onClose={() => setAction(null)} t={t} />
      : action && <ChangeStopDialog {...{ action, itinerary, dayId, durations, days, planner, journey, t, canEdit }}
        onClose={changed => { setAction(null); if (changed) select(null); }} />}
  </section>;
}
