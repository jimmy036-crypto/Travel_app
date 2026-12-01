import React, { useState } from 'react';
import { Button } from '../../components/ui/Button.jsx';
import { Icon } from '../../components/ui/Icon.jsx';
import { parseDateOnlyLocal } from '../../helpers.js';
import { groupMemories } from './journalModel.js';
import { PreservationStatus } from './PreservationStatus.jsx';
import { MemoryPostcard } from './MemoryPostcard.jsx';
import './memory-entry.css';
import './memory-magazine.css';

function RecordTrip({ trips, onRecord, isOnline }) {
  const [expanded, setExpanded] = useState(false);
  const multiple = trips.length > 1;
  const showChoices = multiple && expanded && isOnline;
  const choose = () => multiple ? setExpanded(!expanded) : onRecord(trips[0]);
  return <div className="memory-entry">
    <Button variant="primary" leadingIcon={<Icon name="edit" size={17} />} onClick={choose} disabled={!isOnline} aria-expanded={multiple ? showChoices : undefined} aria-controls={showChoices ? 'memory-trip-choices' : undefined}>記錄一趟旅行</Button>
    {!isOnline ? <p role="status" className="journal-help">連線後即可記錄旅行。</p> : null}
    {showChoices ? <fieldset id="memory-trip-choices" className="memory-trip-choices">
      <legend>選擇要記錄的旅程</legend>
      <ul>{trips.map((trip) => <li key={trip.roomId}>
        <button type="button" onClick={() => onRecord(trip)}>
          <span><strong>{trip.title || trip.roomId}</strong><small>{[trip.destination, trip.startDate].filter(Boolean).join(' · ')}</small></span>
          <Icon name="chevronRight" size={16} />
        </button>
      </li>)}</ul>
    </fieldset> : null}
  </div>;
}

function JournalEntry({ memory, lead, cover, summary, error, onView }) {
  const dates = [...new Set([memory.startDate, memory.endDate].filter(Boolean))].join(' — ');
  const note = memory.note?.trim();
  const artwork = cover ? 'photo' : note ? 'quote' : 'ticket';
  const departure = artwork === 'ticket' && parseDateOnlyLocal(memory.startDate);

  return <article className="magazine-entry" data-lead={lead} data-artwork={artwork}
    data-testid="memory-card" data-room-id={memory.roomId}>
    {cover && <div className="magazine-image">{cover}</div>}
    {artwork === 'ticket' && <div className="magazine-stub" aria-hidden="true">{departure
      ? <><small>{departure.getMonth() + 1} 月</small><strong>{String(departure.getDate()).padStart(2, '0')}</strong></>
      : <Icon name="ticket" size={23} />}</div>}
    <div className="magazine-copy">
      <p className="magazine-dateline">{[memory.destination, dates].filter(Boolean).join(' · ')}</p>
      <h4 className="magazine-trip-title">
        <button type="button" className="magazine-read" data-journal-focus={`memory:${memory.roomId}`} aria-label={`重溫這趟旅行：${memory.title}`}
          onClick={() => onView(memory.roomId)}>{memory.title}</button>
      </h4>
      {note && <p className="magazine-quote">{note}</p>}
      {(error || summary?.state !== 'complete') && <PreservationStatus summary={summary} error={error} />}
    </div>
    <Icon className="magazine-arrow" name="chevronRight" size={20} />
  </article>;
}

export function MemoriesPage({ memories = {}, eligibleTrips = [], tripListStatus, onRecordTrip, onOpenTrips, isOnline = true, onView, onReview, archiveSummaries = {}, archiveErrors = {}, query = '', onQueryChange = () => {}, renderCover }) {
  const groups = groupMemories(memories, query);
  const emptyJournal = !query && !groups.length;
  return <section className="memory-magazine" aria-labelledby="memories-title">
    <header className="magazine-masthead">
      <h2 id="memories-title">旅行回憶</h2>
      {onReview && <button type="button" className="magazine-review-link" data-journal-focus="review" onClick={onReview}>
        <Icon name="book" size={17} />年度回顧<Icon name="chevronRight" size={15} />
      </button>}
    </header>
    {emptyJournal ? <div className="memory-entry-panel">
      <MemoryPostcard />
      <p>{eligibleTrips.length ? '選一趟旅行，留下第一張明信片。' : tripListStatus || '建立或加入旅程後，就能留下回憶。'}</p>
      {eligibleTrips.length ? <RecordTrip trips={eligibleTrips} onRecord={onRecordTrip} isOnline={isOnline} />
        : !tripListStatus && onOpenTrips ? <Button onClick={onOpenTrips}>前往我的旅程</Button> : null}
    </div> : <div className="magazine-tools">
      <label className="journal-field"><span className="sr-only">搜尋旅行回憶</span>
        <input name="memory-search" autoComplete="off" type="search" value={query}
          onChange={(event) => onQueryChange(event.target.value)} placeholder="搜尋旅程、城市或感想" />
      </label>
      {eligibleTrips.length > 0 && <RecordTrip trips={eligibleTrips} onRecord={onRecordTrip} isOnline={isOnline} />}
    </div>}
    {!groups.length && query ? <p className="journal-notice" role="status">找不到符合的回憶</p> : null}
    {groups.map(({ year, memories: entries }) => <section key={year} className="magazine-edition" aria-label={`${year} 年回憶`}>
      <h3 className="magazine-year">{year}</h3>
      {entries.map((memory, index) => <JournalEntry key={memory.roomId} memory={memory} lead={index === 0}
        cover={renderCover?.(memory)} summary={archiveSummaries[memory.roomId]} error={archiveErrors[memory.roomId]} onView={onView} />)}
    </section>)}
  </section>;
}
