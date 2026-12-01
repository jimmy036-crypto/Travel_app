import React, { useState } from 'react';
import { Button } from '../../components/ui/Button.jsx';
import { Icon } from '../../components/ui/Icon.jsx';
import { COLLECTION_LIMIT, isVisited, PAGE_SIZE } from './collectionModel.js';

const filters = [['all', '全部'], ['wanted', '想去'], ['visited', '去過']];

export function CollectionPlaces({ items = {}, memories, onEdit, onOpenVisit, browse, onBrowse }) {
  const [localBrowse, setLocalBrowse] = useState({});
  const state = browse ?? localBrowse;
  const query = state.query || '';
  const filter = filters.some(([value]) => value === state.status) ? state.status : 'all';
  const page = Math.max(1, Math.min(Math.ceil(COLLECTION_LIMIT / PAGE_SIZE), Math.floor(Number(state.page)) || 1));
  const limit = PAGE_SIZE * page;
  const change = onBrowse || ((patch) => setLocalBrowse((previous) => ({ ...previous, ...patch })));
  const normalized = query.trim().toLocaleLowerCase();
  const matches = Object.entries(items).filter(([, item]) => {
    const visited = isVisited(item, memories);
    return (filter === 'all' || (filter === 'visited') === visited) && [item.name, item.city].some((value) => String(value || '').toLocaleLowerCase().includes(normalized));
  });
  return <div className="collection-places">
    <label className="journal-field">搜尋收藏地點<input type="search" value={query} placeholder="地點或城市" onChange={(event) => change({ query: event.target.value, page: '' })} /></label>
    <div className="collection-filters" role="group" aria-label="收藏到訪狀態">
      {filters.map(([value, label]) => <button key={value} type="button" aria-pressed={filter === value} onClick={() => change({ status: value === 'all' ? '' : value, page: '' })}>{label}</button>)}
    </div>
    <p className="collection-count" role="status">{matches.length ? `顯示 ${Math.min(limit, matches.length)} / ${matches.length} 個地點` : !Object.keys(items).length ? '清單裡還沒有地點' : '找不到符合的收藏地點'}</p>
    <ul className="collection-rows" aria-label="收藏地點">
      {matches.slice(0, limit).map(([id, item]) => {
        const visited = isVisited(item, memories);
        const linked = visited ? { roomId: item.roomId, visitId: item.visitId } : null;
        const original = memories[item.sourceRoomId]?.visits?.[item.sourceVisitId]?.status === 'visited' ? { roomId: item.sourceRoomId, visitId: item.sourceVisitId } : null;
        const first = linked || original;
        const distinct = original && linked && (original.roomId !== linked.roomId || original.visitId !== linked.visitId);
        return <li key={id}>
          <div className="collection-place-data"><span aria-hidden="true" className="collection-mark"><Icon name={visited ? 'checkCircle' : 'bookmark'} size={18} /></span>
            <div><strong>{item.name}</strong><small>{[item.city, visited ? '去過' : '想去', memories[first?.roomId]?.title].filter(Boolean).join(' · ')}</small></div>
          </div>
          <div className="collection-place-actions">
            {first && onOpenVisit ? <button className="journal-text-action" type="button" data-journal-focus={`linked-visit:${id}`} aria-label={`查看${item.name}的足跡`} onClick={() => onOpenVisit(first.roomId, first.visitId)}>查看足跡</button> : null}
            {distinct && onOpenVisit ? <button className="journal-text-action" type="button" data-journal-focus={`source-visit:${id}`} aria-label={`查看${item.name}的原始足跡`} onClick={() => onOpenVisit(original.roomId, original.visitId)}>原始足跡</button> : null}
            <button className="journal-text-action" type="button" aria-label={`編輯${item.name}`} onClick={() => onEdit(id)}>編輯</button>
          </div>
        </li>;
      })}
    </ul>
    {limit < matches.length ? <Button onClick={() => change({ page: String(page + 1) })}>載入更多地點</Button> : null}
  </div>;
}
