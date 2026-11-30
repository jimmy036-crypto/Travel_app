import React, { useState } from 'react';
import { Button } from '../../components/ui/Button.jsx';
import { Icon } from '../../components/ui/Icon.jsx';
import { groupMemories } from './journalModel.js';
import { PreservationStatus } from './PreservationStatus.jsx';
import { MemoryPostcard } from './MemoryPostcard.jsx';
import './memory-entry.css';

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

export function MemoriesPage({ memories = {}, eligibleTrips = [], tripListStatus, onRecordTrip, onOpenTrips, isOnline = true, onView, archiveSummaries = {}, archiveErrors = {}, query = '', onQueryChange = () => {}, renderCover, t = {} }) {
  const groups = groupMemories(memories, query);
  const emptyJournal = !query && !groups.length;
  return <section aria-labelledby="memories-title">
    <div className="journal-heading"><h2 id="memories-title">旅行回憶</h2>
      {!emptyJournal ? <label className="journal-field"><span className="sr-only">搜尋旅行回憶</span><input name="memory-search" autoComplete="off" type="search" value={query} onChange={(event) => onQueryChange(event.target.value)} placeholder="搜尋旅程、城市或感想" /></label> : null}
    </div>
    <div className={emptyJournal ? 'memory-entry-panel' : 'memory-entry-toolbar'}>
      {emptyJournal ? <><MemoryPostcard /><p>{eligibleTrips.length ? '選一趟旅行，留下第一張明信片。' : tripListStatus || '建立或加入旅程後，就能留下回憶。'}</p></> : null}
      {eligibleTrips.length ? <RecordTrip trips={eligibleTrips} onRecord={onRecordTrip} isOnline={isOnline} />
        : emptyJournal && !tripListStatus && onOpenTrips ? <Button onClick={onOpenTrips}>前往我的旅程</Button> : null}
    </div>
    {!groups.length && query ? <p className="journal-notice" role="status">找不到符合的回憶</p> : null}
    {groups.map(({ year, memories: entries }) => <section key={year} className="journal-year" aria-label={`${year} 年回憶`}><h3>{year}</h3><div className="journal-grid">{entries.map((memory) => {
      const visited = Object.values(memory.visits || {}).filter((visit) => visit.status === 'visited').length;
      const cover = renderCover?.(memory);
      const dates = [...new Set([memory.startDate, memory.endDate].filter(Boolean))].join(' — ');
      return <article key={memory.roomId} data-testid="memory-card" data-room-id={memory.roomId} className={`journal-card ${t.cardBg || ''}`}>
        {cover && <div className="journal-cover">{cover}</div>}
        <div className="journal-card-body">
          <div className="journal-card-meta">
            {memory.destination && <span><Icon name="location" size={16} />{memory.destination}</span>}
            {dates && <span>{dates}</span>}
          </div>
          <h3>{memory.title}</h3>
          {memory.note && <p className="journal-excerpt">{memory.note}</p>}
          <div className="journal-card-meta">
            <PreservationStatus summary={archiveSummaries[memory.roomId]} error={archiveErrors[memory.roomId]} />
            {visited > 0 && <span>已到訪 {visited} 處</span>}
          </div>
          <button type="button" className="journal-read-link" onClick={() => onView(memory.roomId)}>重溫這趟旅行<Icon name="chevronRight" size={17} /></button>
        </div>
      </article>;
    })}</div></section>)}
  </section>;
}
