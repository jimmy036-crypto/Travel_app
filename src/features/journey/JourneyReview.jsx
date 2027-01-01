import React, { useState } from 'react';
import { Button } from '../../components/ui/Button.jsx';
import { Icon } from '../../components/ui/Icon.jsx';
import { RevisitCollectionSheet } from '../memories/RevisitCollectionSheet.jsx';
import { visitDraft, stopName } from './journeyModel.js';
import { getDayDisplay } from '../../helpers.js';

export function JourneyReview({ journey, itinerary, days, meta, onRecord, accountUid, journal, isOnline, t, total, onLive, onExpense, confirm }) {
  const [collecting, setCollecting] = useState(false);
  const [saved, setSaved] = useState('');
  const visits = visitDraft(itinerary, meta.startDate, journey.records);
  const entries = Object.values(visits);
  const skipped = entries.filter(place => place.status === 'missed');
  const visited = entries.filter(place => place.status === 'visited').length;
  const elapsed = entries.reduce((sum, place) => sum + (journey.records[place.itemId]?.duration || 0), 0);
  const clear = async () => {
    if (await confirm({ title: '清除此裝置的旅行紀錄？', description: '會清除本機到訪、筆記與車位資料。共同行程與已收進回憶的內容會保留。',
      confirmLabel: '清除本機紀錄', variant: 'danger' })) journey.clear();
  };

  return <section aria-label="旅程回顧" className={`journey-page ${t.mainText}`} data-testid="journey-review">
    <div className="journey-row"><h2>旅程回顧</h2><button className="journey-text" onClick={onExpense}>旅費 NT$ {total.toLocaleString()}</button></div>
    <p className={t.subText}>{visited} 站到訪 · {skipped.length} 站跳過{elapsed > 0 && ` · 停留 ${elapsed} 分鐘`}</p>
    {!entries.length && <p className="journey-note">在「旅行中」按下「我已抵達」，就能在這裡看見走過的地方。</p>}
    {days.map(dayId => {
      const stops = itinerary[dayId].filter(stop => journey.records[stop.id]?.status || journey.records[stop.id]?.note || journey.records[stop.id]?.delay);
      if (!stops.length) return null;
      return <section key={dayId}><h3>{getDayDisplay(dayId, meta.startDate).dateStr || dayId}</h3>
        {stops.map(stop => {
          const data = journey.records[stop.id];
          return <article key={stop.id} className="journey-event">
            <Icon name={data.status === 'skipped' ? 'bookmark' : 'location'} size={20} />
            <div><strong>{stopName(stop)}</strong>
              <p className={t.subText}>{data.status === 'skipped' ? '跳過' : data.arrival || '筆記'}
                {data.departure && ` — ${data.departure} · ${data.duration} 分鐘`}
                {data.delay && ` · 延長 ${data.delay} 分鐘`}</p>
              {data.note && <p>{data.note}</p>}
            </div></article>;
        })}
      </section>;
    })}
    <div className="journey-actions">
      {!entries.length && <Button onClick={onLive}>前往旅行中</Button>}
      {skipped.length > 0 && accountUid && journal &&
        <Button onClick={() => setCollecting(true)}>收藏跳過的地點</Button>}
      {onRecord && <Button variant="primary" disabled={!isOnline || journal.loading || !!journal.error}
        onClick={() => onRecord(visits)}>整理並收進回憶</Button>}
    </div>
    {saved && <p role="status">{saved}</p>}
    <p className={t.subText}>到訪時間和筆記先保留在這台裝置。{onRecord ? '確認收進回憶後，會保存到個人帳號。' : '可隨時切回規劃。'}</p>
    {(Object.keys(journey.records).length > 0 || journey.parking) && <Button variant="ghost" onClick={clear}>清除本機紀錄</Button>}
    {collecting && <RevisitCollectionSheet accountUid={accountUid} collections={journal.collections} memories={journal.memories}
      incoming={{ title: `${meta.title} · 下次想去`.slice(0, 60), items: skipped.map(place => ({ name: place.name, city: '' })) }}
      onSave={journal.saveCollection} onClose={() => setCollecting(false)} onSaved={() => { setSaved('已加入個人收藏'); setCollecting(false); }} isOnline={isOnline} t={t} />}
  </section>;
}
