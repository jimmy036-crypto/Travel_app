import React, { useState } from 'react';
import { Button } from '../../components/ui/Button.jsx';
import { Icon } from '../../components/ui/Icon.jsx';
import { buildAnnualReview, buildPassportStamps, getMemoryYear } from './journalModel.js';
import './memory-magazine.css';

export function PassportReview({ memories = {}, collections = {}, onBack, onOpenMemory, onOpenCity, onOpenCollection, onShare, selectedYear, onYearChange, selectedHighlight, onHighlightChange, renderCover }) {
  const years = [...new Set(Object.values(memories).map(getMemoryYear).filter((year) => /^\d{4}$/.test(year)))].sort().reverse();
  const [localYear, setLocalYear] = useState('');
  const [localHighlight, setLocalHighlight] = useState('');
  const requestedYear = selectedYear ?? localYear;
  const year = years.includes(requestedYear) ? requestedYear : years[0] || String(new Date().getFullYear());
  const annual = buildAnnualReview(memories, year);
  const highlightId = selectedHighlight ?? localHighlight;
  const highlight = annual.memories.find((memory) => memory.roomId === highlightId);
  const stamps = buildPassportStamps(memories, collections);
  const hasMemories = Object.keys(memories).length > 0;
  const back = onBack && <button type="button" className="reader-back" onClick={onBack}><Icon name="arrowLeft" size={17} />返回旅行回憶</button>;
  if (!hasMemories && !stamps.length) return back ? <section className="journal-passport">{back}<h2>年度回顧</h2><p>留下第一趟回憶後，就能在這裡回顧。</p></section> : null;

  const openStamp = ({ target }) => {
    if (target.kind === 'city') onOpenCity?.(target.id);
    else if (target.kind === 'collection') onOpenCollection?.(target.id);
    else onOpenMemory?.(target.id);
  };
  return <section className="journal-passport" aria-label="旅行護照與年度回顧">
    {back}
    <header className="magazine-masthead"><h2>年度回顧</h2>
      {hasMemories && <Button onClick={onShare}>選擇回憶來分享</Button>}
    </header>
    {hasMemories && <section aria-label="年度旅行回顧" className="passport-year">
      <label className="journal-field"><span className="sr-only">回顧年份</span><select value={year} onChange={(event) => {
        setLocalYear(event.target.value); onYearChange?.(event.target.value);
      }}>{(years.length ? years : [year]).map((entry) => <option key={entry} value={entry}>{entry} 年</option>)}</select></label>
      <div className="journal-stats">
        <span><strong>{annual.tripCount}</strong> 趟旅行</span>
        <span><strong>{annual.cityCount}</strong> 座城市</span>
        <span><strong>{annual.placeCount}</strong> 個到訪地點</span>
      </div>
      <details className="journal-count-method"><summary>如何計算足跡？</summary><p>依出發年份統計。地點計入已確認的到訪，城市計入已辨識的城市紀錄。</p></details>
      {annual.memories.length ? <div className="passport-highlight">
        <label className="journal-field">年度代表回憶<select value={highlight?.roomId || ''} onChange={(event) => {
          setLocalHighlight(event.target.value); onHighlightChange?.(event.target.value);
        }}><option value="">選一趟最想記住的旅行</option>
          {annual.memories.map((memory) => <option key={memory.roomId} value={memory.roomId}>{memory.title}</option>)}
        </select></label>
        {highlight && <article>
          {renderCover?.(highlight, { selectable: true })}
          {highlight.note && <blockquote>{highlight.note}</blockquote>}
          <Button onClick={() => onOpenMemory?.(highlight.roomId)}>重溫代表回憶</Button>
        </article>}
      </div> : <p>這一年還沒有旅行回憶。</p>}
    </section>}
    {stamps.length > 0 && <section className="passport-stamps"><h3>旅行護照</h3>
      <div>{stamps.map((stamp) => <button key={stamp.id} type="button" className="journal-stamp" onClick={() => openStamp(stamp)}>
        <small>{stamp.kind === 'first' ? '首次體驗' : stamp.kind === 'return' ? '再次相遇' : '個人收藏'}</small>
        <strong>{stamp.title}</strong><span>{stamp.description}</span>
      </button>)}</div>
    </section>}
  </section>;
}
