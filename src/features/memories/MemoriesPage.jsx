import React, { useState } from 'react';
import { Button } from '../../components/ui/Button.jsx';
import { Icon } from '../../components/ui/Icon.jsx';
import { parseDateOnlyLocal } from '../../helpers.js';
import { cropStyle } from './coverPhoto.js';
import { matchCoverArt, artById } from './coverArt.js';
import { groupMemories } from './journalModel.js';
import { PreservationStatus } from './PreservationStatus.jsx';
import { MemoryPostcard } from './MemoryPostcard.jsx';
import './memory-entry.css';
import './memory-magazine.css';

function RecordTrip({ trips, onRecord, isOnline, compact = false }) {
  const [expanded, setExpanded] = useState(false);
  const multiple = trips.length > 1;
  const showChoices = multiple && expanded && isOnline;
  const choose = () => multiple ? setExpanded(!expanded) : onRecord(trips[0]);
  return <div className="memory-entry">
    <Button variant="primary" aria-label="記錄一趟旅行" leadingIcon={<Icon name="plus" size={17} />} onClick={choose} disabled={!isOnline} aria-expanded={multiple ? showChoices : undefined} aria-controls={showChoices ? 'memory-trip-choices' : undefined}>{compact ? '記錄' : '記錄一趟旅行'}</Button>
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

function JournalEntry({ memory, lead, featured, cover, art, preference, summary, error, onView }) {
  const start = String(memory.startDate || '');
  const end = String(memory.endDate || '');
  const through = start.slice(0, 4) === end.slice(0, 4) ? end.slice(5) : end;
  const dates = (start && end && start !== end ? `${start} – ${through}` : start || end).replaceAll('-', '.');
  const visits = featured ? Object.values(memory.visits || {}).filter((visit) => visit?.status === 'visited').length : 0;
  const note = memory.note?.trim();
  const artwork = cover ? 'photo' : note ? 'quote' : 'ticket';
  const departure = artwork === 'ticket' && parseDateOnlyLocal(memory.startDate);

  return <article className="magazine-entry" data-lead={lead} data-featured={featured} data-artwork={artwork}
    data-testid="memory-card" data-room-id={memory.roomId}>
    <div className="magazine-image" data-print={cover ? undefined : art.id}>
      {cover || <img src={art.url} alt="" style={cropStyle(preference)} loading={featured ? 'eager' : 'lazy'} />}
    </div>
    {artwork === 'ticket' && <div className="magazine-stub" aria-hidden="true">{departure
      ? <><small>{departure.getMonth() + 1} 月</small><strong>{String(departure.getDate()).padStart(2, '0')}</strong></>
      : <Icon name="ticket" size={23} />}</div>}
    {visits > 0 && <span className="magazine-count"><Icon name="location" size={15} />{visits} 筆到訪</span>}
    <div className="magazine-copy">
      <p className="magazine-dateline">{dates || memory.destination}</p>
      <h4 className="magazine-trip-title">
        <button type="button" className="magazine-read" data-journal-focus={`memory:${memory.roomId}`} aria-label={`重溫這趟旅行：${memory.title}`}
          onClick={() => onView(memory.roomId)}>{memory.title}</button>
      </h4>
      {note && <p className="magazine-quote">{note}</p>}
      {(error || summary?.state !== 'complete') && <PreservationStatus summary={summary} error={error} />}
    </div>
  </article>;
}

export function MemoriesPage({ memories = {}, eligibleTrips = [], tripListStatus, onRecordTrip, onOpenTrips, isOnline = true, onView, onReview, archiveSummaries = {}, archiveErrors = {}, query = '', onQueryChange = () => {}, renderCover,
  groups = groupMemories(memories, query), covers, suggestions = matchCoverArt(groups, covers) }) {
  const emptyJournal = !query && !groups.length;
  const review = onReview && <button type="button" className="magazine-review-link" data-journal-focus="review" onClick={onReview}>
    <Icon name="calendar" size={17} />年度回顧
  </button>;
  return <section className="memory-magazine" aria-labelledby="memories-title">
    <header className="magazine-masthead">
      <h2 id="memories-title">旅行回憶</h2>
      {emptyJournal ? review : eligibleTrips.length > 0 && <RecordTrip compact trips={eligibleTrips} onRecord={onRecordTrip} isOnline={isOnline} />}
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
      {review}
    </div>}
    {!groups.length && query ? <p className="journal-notice" role="status">找不到符合的回憶</p> : null}
    {groups.map(({ year, memories: entries }, groupIndex) => <section key={year} className="magazine-edition" aria-label={`${year} 年回憶`}>
      <h3 className="magazine-year">{year}<span>{entries.length} 趟旅程</span></h3>
      {entries.map((memory, index) => <JournalEntry key={memory.roomId} memory={memory} lead={index === 0} featured={groupIndex === 0 && index === 0}
        preference={covers?.[memory.roomId]} art={artById[covers?.[memory.roomId]?.artId] || suggestions.get(memory.roomId)}
        cover={renderCover?.(memory)} summary={archiveSummaries[memory.roomId]} error={archiveErrors[memory.roomId]} onView={onView} />)}
    </section>)}
  </section>;
}
