import React, { useState } from 'react';
import { ResponsiveBottomSheet } from '../../components/ResponsiveBottomSheet.jsx';
import { Button } from '../../components/ui/Button.jsx';
import { PAGE_SIZE } from './collectionModel.js';

export function CollectionVisitPicker({ choices, selected, onChoose, onClose, trigger, t }) {
  const [query, setQuery] = useState('');
  const [limit, setLimit] = useState(PAGE_SIZE);
  const needle = query.trim().toLocaleLowerCase();
  const matches = choices.filter((choice) => choice.label.toLocaleLowerCase().includes(needle));
  return <ResponsiveBottomSheet labelledBy="visit-picker-title" onClose={onClose} initialFocusSelector="#collection-visit-search"
    returnFocusTarget={trigger} panelClassName={`journal-dialog ${t.modalBg || 'bg-white text-slate-900'}`}>
    <div className="journal-form">
      <header className="journal-heading"><h2 id="visit-picker-title">選擇到訪紀錄</h2><Button onClick={onClose}>取消</Button></header>
      <label className="journal-field">搜尋到訪紀錄
        <input id="collection-visit-search" type="search" value={query} placeholder="地點、城市或旅程名稱" onChange={(e) => { setQuery(e.target.value); setLimit(PAGE_SIZE); }} />
      </label>
      <p role="status" className="collection-count">{matches.length ? `顯示 ${Math.min(limit, matches.length)} / ${matches.length} 筆到訪` : '找不到符合的到訪紀錄'}</p>
      {selected ? <Button onClick={() => onChoose(null)}>移除到訪關聯</Button> : null}
      <ul className="collection-visit-results" aria-label="符合的到訪紀錄">
        {matches.slice(0, limit).map((choice) => <li key={choice.key}>
          <button type="button" aria-label={choice.label} aria-pressed={choice.key === selected} onClick={() => onChoose(choice)}>
            <strong>{choice.visit.name}</strong><small>{[choice.visit.city, choice.tripTitle].filter(Boolean).join(' · ')}</small>
          </button>
        </li>)}
      </ul>
      {limit < matches.length ? <Button onClick={() => setLimit(limit + PAGE_SIZE)}>載入更多到訪</Button> : null}
    </div>
  </ResponsiveBottomSheet>;
}
