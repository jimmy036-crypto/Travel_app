import React, { useId, useState } from 'react';
import { ResponsiveBottomSheet } from '../../components/ResponsiveBottomSheet.jsx';
import { Button } from '../../components/ui/Button.jsx';
import { Icon } from '../../components/ui/Icon.jsx';
import { buildFootprints, extractVisitCandidates } from './journalModel.js';
import { MemoryPhotos } from './MemoryPhotos.jsx';
import { PreservationStatus } from './PreservationStatus.jsx';
import { getDayDisplay, sortDayIds } from '../../helpers.js';
import './memory-magazine.css';

function ArchivedDay({ day, places, memory }) {
  const [open, setOpen] = useState(false);
  const contentId = useId();
  const { title, dateStr } = getDayDisplay(day, memory.startDate);
  const visitByItem = new Map();
  if (open) {
    for (const candidate of extractVisitCandidates({ [day]: places }, memory.startDate)) {
      visitByItem.set(candidate.itemId, memory.visits?.[candidate.visitId]);
    }
  }
  return <section className="reader-day">
    <h4><button type="button" aria-expanded={open} aria-controls={contentId} onClick={() => setOpen(!open)}>
      <span>{title}</span>{dateStr && <small>{dateStr}</small>}
      <span className="reader-day-count">{places.length} 項</span><Icon name="chevronRight" size={17} />
    </button></h4>
    <ol id={contentId} hidden={!open}>{open && places.map((place) => {
      const itemId = String(place.id);
      const visit = visitByItem.get(itemId);
      let status = '尚未確認到訪';
      if (visit?.status === 'visited') status = `已去過 · ${visit.city || '城市待整理'}`;
      else if (visit?.status === 'wishlist') status = '留待下次';
      else if (visit?.status === 'missed') status = '這次沒去';
      return <li key={itemId}>
        <strong>{place.customName || place.name || '行程記事'}</strong>
        {place.time && <span>{[place.time, place.stayTime && `停留 ${place.stayTime}`].filter(Boolean).join(' · ')}</span>}
        {visitByItem.has(itemId) && <span className="journal-visit-status">{status}</span>}
        {place.address && <p>{place.address}</p>}
        {[...new Set([place.memo, place.notes].filter(Boolean))].map((note) => <p key={note}>{note}</p>)}
        {visit?.note && <p>{visit.note}</p>}
      </li>;
    })}</ol>
  </section>;
}

export function MemoryDetail({ accountUid, memory, archive, canReadSource = false, isOnline, busy, error, savedMessage, onPreserve, onClose, onChangeCover, onEdit, onRestore, onClone, onDelete, onOpenTrip }) {
  const days = sortDayIds(Object.keys(archive.itinerary || {}));
  const manual = Object.entries(memory.visits || {}).filter(([, visit]) => visit.source === 'manual');
  const summary = archive.summary;
  const cities = buildFootprints({ [memory.roomId]: memory }).filter((city) => !city.unassigned);
  const dates = [...new Set([memory.startDate, memory.endDate].filter(Boolean))].join(' — ');
  const canPreserve = !archive.loading && !archive.error && !['complete', 'copying', 'queued', 'deleting', 'deleted'].includes(summary?.state);

  return <ResponsiveBottomSheet onClose={onClose} labelledBy="memory-detail-title" initialFocusSelector="#memory-detail-title"
    panelClassName="journal-dialog magazine-reader" testId="memory-detail">
    <div className="journal-form reader-pages">
      <header className="reader-header">
        <div className="flex w-full flex-wrap items-center justify-between gap-2">
          <button type="button" className="reader-back" onClick={onClose} aria-label="關閉回憶">
            <Icon name="arrowLeft" size={18} />返回
          </button>
          {onChangeCover && <Button size="sm" onClick={onChangeCover} disabled={busy}
            leadingIcon={<Icon name="palette" size={17} />}>更換封面</Button>}
        </div>
        <h2 id="memory-detail-title" tabIndex={-1}>{memory.title}</h2>
        <p className="magazine-dateline">{[memory.destination, dates].filter(Boolean).join(' · ')}</p>
      </header>
      {savedMessage && <p role="status" className="journal-notice journal-receipt">{savedMessage}</p>}
      <section className="reader-story" aria-label="旅行感想">
        {memory.note && <p>{memory.note}</p>}
        <button type="button" className="journal-text-action" onClick={() => onEdit(memory.roomId, 'note')}>
          {memory.note ? '編輯感想' : '寫下感想'}
        </button>
      </section>
      <MemoryPhotos accountUid={accountUid} roomId={memory.roomId} photos={archive.photos || {}} />
      {archive.loading && <p role="status">正在展開保存的回憶…</p>}
      {archive.error && <div className="journal-error" role="alert">{archive.error}<Button onClick={archive.retry}>重新讀取回憶</Button></div>}
      {error && <p className="journal-error" role="alert">{error}</p>}
      <div className="reader-visits">
        {cities.length > 0 && <p aria-label="去過的城市"><Icon name="location" size={16} />
          {cities.map((city) => [city.city, city.country].filter(Boolean).join('・')).join('、')}</p>}
        <Button onClick={() => onEdit(memory.roomId)}>補充回憶與到訪</Button>
      </div>
      {days.length > 0 && <section aria-label="保存的每日行程"><h3>那幾天走過的路</h3>
        {days.map((day) => <ArchivedDay key={day} day={day} places={Object.values(archive.itinerary[day] || {})} memory={memory} />)}
      </section>}
      {manual.length > 0 && <section><h3>旅途中的意外發現</h3><ul className="reader-discoveries">
        {manual.map(([id, visit]) => <li key={id}><strong>{visit.name}</strong>
          <small>{[visit.city, visit.date].filter(Boolean).join(' · ')}</small>{visit.note && <p>{visit.note}</p>}</li>)}
      </ul></section>}
      <section className="reader-preservation" aria-label="行程與照片保存狀態">
        {(!archive.error || summary) && <PreservationStatus summary={summary} />}
        {summary?.error && <p>{summary.error}</p>}
        {canPreserve && <div className="reader-retry"><p>保存個人副本後，原旅程刪除也能重溫。</p>
          <Button disabled={!isOnline || !canReadSource} loading={busy} onClick={onPreserve}>
            {summary?.state === 'partial' ? '重試未完成照片' : '永久保存行程與照片'}
          </Button>
          {!canReadSource && <p>原旅程已無法存取，未保存的照片目前無法補存；已保存的內容仍保留。</p>}
        </div>}
      </section>
      <details className="journal-more"><summary tabIndex={0}>整理這份回憶</summary><div className="journal-actions mt-3">
        <Button onClick={() => onOpenTrip?.(memory.roomId)} disabled={!canReadSource}>開啟原行程</Button>
        <Button onClick={() => onRestore?.(memory)} disabled={!canReadSource || !isOnline || busy}>還原到首頁</Button>
        <Button onClick={() => onClone?.(memory)} disabled={!summary || ['deleting', 'deleted'].includes(summary.state) || !isOnline}>複製成新旅程</Button>
        <Button variant="danger" onClick={() => onDelete?.(memory)} disabled={!isOnline}>刪除這份個人回憶</Button>
      </div><p className="journal-help">整理個人回憶不會更動旅伴的資料。</p></details>
    </div>
  </ResponsiveBottomSheet>;
}
