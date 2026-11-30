import React, { useEffect, useRef, useState } from 'react';
import { ResponsiveBottomSheet } from '../../components/ResponsiveBottomSheet.jsx';
import { Button } from '../../components/ui/Button.jsx';
import { ConfirmDialog } from '../../components/ui/ConfirmDialog.jsx';
import { activeCollections, COLLECTION_LIMIT, editableItems, newWishlistItem, PAGE_SIZE, revisitKey } from './collectionModel.js';
import { useJournalDraft } from './useJournalDraft.js';
import './collections.css';

function RevisitForm({ accountUid, collections = {}, memories = {}, incoming, onSave, onClose, onSaved, isOnline, t = {}, identity }) {
  const active = activeCollections(collections);
  const places = [...new Map(incoming.items.map((item) => [revisitKey(item), item])).values()];
  const manyPlaces = places.length > PAGE_SIZE;
  const [query, setQuery] = useState('');
  const [limit, setLimit] = useState(PAGE_SIZE);
  const term = query.trim().toLocaleLowerCase();
  const matches = places.filter((item) => [item.name, item.city, item.tripTitle, item.date].some((part) => String(part || '').toLocaleLowerCase().includes(term)));
  const [newId] = useState(() => crypto.randomUUID());
  const journal = useJournalDraft({
    uid: accountUid, kind: 'revisit', recordId: identity, onClose,
    initialValue: { target: active[0]?.id || 'new', newId, title: incoming.title || '', selected: manyPlaces ? [] : places.map(revisitKey) },
  });
  const { draft } = journal;
  const [serverUpdates, setServerUpdates] = useState({});
  const [error, setError] = useState('');
  const [busy, setBusy] = useState(false);
  const pending = useRef(false);
  const mounted = useRef(true);
  useEffect(() => {
    mounted.current = true;
    return () => { mounted.current = false; };
  }, []);
  const creating = draft.target === 'new';
  const id = creating ? draft.newId : draft.target;
  const snapshot = collections[id];
  const authoritative = serverUpdates[id];
  const target = (authoritative?.revision || 0) > (snapshot?.revision || 0) ? authoritative : snapshot;
  const missing = Boolean(target?.deleted || (!creating && !target));
  const title = creating ? draft.title.trim() : target?.title;
  const chosen = new Set(draft.selected);
  const existing = new Set(Object.values(target?.items || {}).map(revisitKey));
  const additions = places.filter((item) => chosen.has(revisitKey(item)) && !existing.has(revisitKey(item)));
  const capacity = COLLECTION_LIMIT - Object.keys(target?.items || {}).length;
  const full = additions.length > capacity;
  const atListLimit = creating && !target && Object.keys(collections).length >= 100;
  const alreadySaved = chosen.size > 0 && additions.length === 0;
  const canSave = isOnline && title && !full && !missing && !atListLimit && additions.length > 0;
  const patch = (next) => { journal.setDraft({ ...draft, ...next }); setError(''); };
  const close = () => { if (!pending.current) journal.requestClose(); };
  const submit = async (event) => {
    event.preventDefault();
    if (pending.current || !canSave) return;
    pending.current = true;
    setBusy(true); setError('');
    try {
      const items = editableItems(target?.items, memories);
      for (const place of additions) items[crypto.randomUUID()] = newWishlistItem(place);
      const result = await onSave({ id, revision: target?.revision || 0, title, items, deleted: false });
      if (!mounted.current) return;
      if (journal.markSaved(draft, result?.collection?.revision)) {
        onSaved?.(result?.collection?.title || title);
        onClose();
      } else setError('已儲存收藏，但此裝置的草稿尚未清除。');
    } catch (problem) {
      if (!mounted.current) return;
      const current = problem.details?.current;
      if (String(problem.code).endsWith('aborted') && current) {
        setServerUpdates((value) => ({ ...value, [id]: current }));
        setError('清單已在其他畫面更新，已保留你的選擇。請確認後再儲存。');
      } else setError(problem.message || '收藏尚未儲存，請重試。');
    } finally { pending.current = false; setBusy(false); }
  };
  return <>
    <ResponsiveBottomSheet onClose={close} labelledBy="revisit-heading" initialFocusSelector="#revisit-heading" panelClassName={`journal-dialog revisit-sheet ${t.modalBg || 'bg-white text-slate-900'}`}>
      <form className="journal-form" onSubmit={submit}>
        <h2 id="revisit-heading" tabIndex={-1}>收藏再訪</h2>
        {places.length === 1 ? <p className="revisit-place"><strong>{places[0].name}</strong> <small>{places[0].city}</small></p> : null}
        <fieldset disabled={busy} className="revisit-fields">
          <label className="journal-field">加入哪份收藏<select value={draft.target} onChange={(e) => patch({ target: e.target.value })}>
            {missing && !creating ? <option value={id}>清單已移除</option> : null}
            {active.filter((entry) => !(entry.id === id && missing)).map((entry) => <option key={entry.id} value={entry.id}>{entry.title}</option>)}
            <option value="new">建立新清單</option>
          </select></label>
          {creating ? <label className="journal-field">收藏主題<input maxLength={120} value={draft.title} onChange={(e) => patch({ title: e.target.value })} /></label> : null}
          {places.length > 1 ? <fieldset className="revisit-candidates"><legend>選取要加入的地點</legend>
            {manyPlaces && <>
              <label className="journal-field">搜尋再訪地點<input type="search" value={query} onChange={(event) => { setQuery(event.target.value); setLimit(PAGE_SIZE); }} placeholder="地點、旅程或日期" /></label>
              <div className="revisit-selection"><small role="status">符合 {matches.length} 筆 · 已選 {chosen.size} 筆</small>
                <button type="button" className="journal-text-action" disabled={!matches.length} onClick={() => patch({ selected: [...new Set([...chosen, ...matches.slice(0, limit).map(revisitKey)])] })}>選取目前顯示的地點</button>
                <button type="button" className="journal-text-action" disabled={!chosen.size} onClick={() => patch({ selected: [] })}>清除選取</button></div>
            </>}
            {matches.slice(0, limit).map((item) => {
            const key = revisitKey(item);
            const context = [item.tripTitle, item.date].filter(Boolean).join(' · ');
            return <label className="journal-check" key={key}><input type="checkbox" checked={chosen.has(key)} onChange={(e) => patch({ selected: e.target.checked ? [...chosen, key] : draft.selected.filter((selected) => selected !== key) })} /><span>{item.name}{context && <small className="revisit-origin">{context}</small>}</span></label>;
          })}
            {matches.length > limit && <Button onClick={() => setLimit(limit + PAGE_SIZE)}>載入更多再訪地點</Button>}
          </fieldset> : null}
        </fieldset>
        {atListLimit ? <p role="status">清單數量已達上限，請選擇既有收藏。</p> : missing ? <p role="status">這份收藏已移除，請換一份清單。</p> : full ? <p role="status">每份收藏最多 200 個地點，目前還能加入 {Math.max(0, capacity)} 個。請換一份清單或減少選取地點。</p>
          : alreadySaved ? <p role="status">所選地點已在這份收藏。</p> : null}
        {error || journal.persistenceError ? <p className="journal-error" role="alert">{error || journal.persistenceError}</p> : null}
        {!isOnline ? <p role="status">目前離線，連線後可儲存。</p> : null}
        <div className="journal-actions"><Button type="submit" variant="primary" loading={busy} disabled={!canSave}>儲存收藏</Button><Button onClick={close} disabled={busy}>取消</Button></div>
      </form>
    </ResponsiveBottomSheet>
    <ConfirmDialog open={journal.closeConfirmation} title="保留未完成的收藏？" description={journal.persistenceError || '下次從同一個足跡開啟時可繼續。'} cancelLabel="繼續選擇" confirmLabel={journal.persistenceError ? '仍要離開' : '保留草稿並關閉'} onConfirm={journal.confirmClose} onCancel={journal.cancelClose} />
  </>;
}

export function RevisitCollectionSheet(props) {
  const identity = JSON.stringify([props.incoming.title || '', ...props.incoming.items.map(revisitKey)]);
  return <RevisitForm key={JSON.stringify([props.accountUid, identity])} {...props} identity={identity} />;
}
