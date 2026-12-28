import React, { useMemo, useRef, useState } from 'react';
import { Button } from '../../components/ui/Button.jsx';
import { ConfirmDialog } from '../../components/ui/ConfirmDialog.jsx';
import { ResponsiveBottomSheet } from '../../components/ResponsiveBottomSheet.jsx';
import { MemoryConflictDialog } from './MemoryConflictDialog.jsx';
import { useJournalDraft } from './useJournalDraft.js';
import { CollectionVisitPicker } from './CollectionVisitPicker.jsx';
import { CollectionPlaces } from './CollectionPlaces.jsx';
import { COLLECTION_LIMIT, editableItems, sourceKey } from './collectionModel.js';

const emptyPending = () => ({ name: '', city: '', link: '' });
const formValue = (collection) => ({ id: collection.id, title: collection.title || '', items: collection.items || {}, pending: emptyPending() });
export function CollectionEditor({ accountUid, collection, latestCollection, itemId, memories, onSave, onSaved, onClose, isOnline, t }) {
  const draftState = useJournalDraft({ uid: accountUid, kind: 'collection', recordId: collection.revision ? collection.id : 'new', initialValue: formValue(collection), revision: collection.revision || 0, onClose });
  const { draft, setDraft } = draftState;
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  const [invalidField, setInvalidField] = useState('');
  const [focusedId, setFocusedId] = useState(itemId || '');
  const saving = useRef(false);
  const currentItems = editableItems(draft.items, memories);
  const ids = Object.keys(currentItems);
  const id = focusedId || (ids.length === 1 ? ids[0] : '');
  const item = currentItems[id];
  const itemHeading = useRef(null);
  const [picker, setPicker] = useState(null);
  const { name, city, link } = draft.pending;
  const choices = useMemo(() => Object.entries(memories).flatMap(([roomId, memory]) =>
    Object.entries(memory.visits || {}).filter(([, visit]) => visit.status === 'visited').map(([visitId, visit]) => ({
      key: JSON.stringify([roomId, visitId]), roomId, visitId, visit, tripTitle: memory.title,
      label: [visit.name, visit.city, memory.title].filter(Boolean).join(' · '),
    }))), [memories]);
  const selectedVisit = item?.roomId ? JSON.stringify([item.roomId, item.visitId]) : '';
  const pendingChoice = link && choices.find((entry) => entry.key === link);
  const chooseVisit = (choice) => {
    if (picker.pending) patchPending({ link: choice?.key || '' });
    else if (currentItems[picker.itemId]) {
      const changed = { ...currentItems[picker.itemId], roomId: choice?.roomId || '', visitId: choice?.visitId || '' };
      if (choice) { changed.name = choice.visit.name; changed.city = choice.visit.city || ''; }
      setDraft({ ...draft, items: { ...draft.items, [picker.itemId]: changed } });
      setError(''); setInvalidField('');
    }
    setPicker(null);
  };
  const patchPending = (patch) => { setDraft({ ...draft, pending: { ...draft.pending, ...patch } }); setInvalidField(''); setError(''); };
  const fail = (message, field) => {
    setError(message); setInvalidField(field);
    document.getElementById(`collection-${field}`)?.focus();
    return null;
  };
  const withPendingItem = (required = false) => {
    if (!name.trim() && !city.trim() && !link && !required) return currentItems;
    const choice = pendingChoice;
    if (!choice && !name.trim()) return fail('請填寫想去的地方，或選擇已確認的到訪。', 'pending-name');
    const item = choice ? { name: choice.visit.name, city: choice.visit.city, roomId: choice.roomId, visitId: choice.visitId } : { name: name.trim(), city: city.trim(), roomId: '', visitId: '' };
    if (choice && Object.values(currentItems).some((existing) => sourceKey(existing) === sourceKey(item))) return currentItems;
    if (Object.keys(currentItems).length >= COLLECTION_LIMIT) return fail('每份收藏最多 200 個地點，請先移除部分地點。', 'pending-name');
    return { ...currentItems, [crypto.randomUUID()]: item };
  };
  const add = () => {
    const items = withPendingItem(true);
    if (items) { setDraft({ ...draft, items, pending: emptyPending() }); setError(''); setInvalidField(''); }
  };
  const save = async (event) => {
    event.preventDefault(); if (saving.current || !isOnline) return;
    if (!draft.title.trim()) { fail('請填寫收藏主題。', 'title'); return; }
    const items = withPendingItem();
    if (!items) return;
    const invalidItem = Object.entries(items).find(([, item]) => !item.name.trim());
    if (invalidItem) { setFocusedId(invalidItem[0]); fail('請填寫地點名稱。', `item-${invalidItem[0]}`); return; }
    if (Object.keys(items).length > COLLECTION_LIMIT) { fail('每份收藏最多 200 個地點。', 'title'); return; }
    const value = { ...draft, title: draft.title.trim(), items, pending: emptyPending() };
    setDraft(value);
    const beginLatestConflict = (latest) => {
      if (!latest || latest.revision <= draftState.baseRevision) return false;
      if (latest.deleted) { setError('這份收藏已刪除，草稿仍保留在此裝置。'); return true; }
      draftState.beginConflict({ value: formValue(latest), revision: latest.revision });
      return true;
    };
    if (latestCollection?.deleted) { setError('這份收藏已刪除，草稿仍保留在此裝置。'); return; }
    if (beginLatestConflict(latestCollection)) return;
    saving.current = true;
    setBusy(true); setError(''); setInvalidField('');
    try {
      const result = await onSave({ id: draft.id, revision: draftState.baseRevision, title: value.title, items, deleted: false });
      if (draftState.markSaved(value, result?.collection?.revision)) {
        onSaved?.(value.title);
        onClose();
      } else setError('已儲存收藏，但此裝置的草稿尚未清除。');
    } catch (nextError) {
      if (!String(nextError.code).endsWith('aborted') || !beginLatestConflict(nextError.details?.current || latestCollection)) setError(nextError.message || '收藏尚未儲存，請再試一次。');
    } finally { saving.current = false; setBusy(false); }
  };
  const close = () => { if (!busy) draftState.requestClose(); };
  return <>
    <ResponsiveBottomSheet onClose={close} labelledBy="collection-editor-title" panelClassName={`journal-dialog ${t.modalBg || 'bg-white text-slate-900'}`}>
      <form className="journal-form" onSubmit={save}><div className="journal-heading"><h2 id="collection-editor-title">收藏下一趟的靈感</h2><Button onClick={close} disabled={busy}>關閉</Button></div>
        <fieldset disabled={busy} className="space-y-4"><label className="journal-field">收藏主題<input id="collection-title" maxLength={120} value={draft.title} aria-invalid={invalidField === 'title'} onChange={(event) => setDraft({ ...draft, title: event.target.value })} placeholder="例如：美術館、溫泉、山岳、咖啡店" /></label>
          {invalidField === 'title' ? <p role="alert" className="journal-error">{error}</p> : null}
          {item ? <section className="collection-item-editor" aria-label={`編輯${item.name || '地點'}`}>
            <div className="journal-heading"><h3 tabIndex={-1} ref={itemHeading}>{item.name || '編輯地點'}</h3><Button size="sm" onClick={() => { const items = { ...draft.items }; delete items[id]; setDraft({ ...draft, items }); setFocusedId(''); }} aria-label={`移除 ${item.name}`}>移除</Button></div>
            {!item.roomId ? <div className="mt-3 grid gap-3 sm:grid-cols-2"><label className="journal-field">地點名稱<input id={`collection-item-${id}`} maxLength={160} value={item.name} aria-invalid={invalidField === `item-${id}`} onChange={(event) => setDraft({ ...draft, items: { ...draft.items, [id]: { ...item, name: event.target.value } } })} /></label><label className="journal-field">所在城市<input maxLength={120} value={item.city} onChange={(event) => setDraft({ ...draft, items: { ...draft.items, [id]: { ...item, city: event.target.value } } })} /></label></div> : null}
            {invalidField === `item-${id}` ? <p role="alert" className="journal-error">{error}</p> : null}
            <div className="journal-field">到訪紀錄
              <Button aria-label={`${item.name}的收藏到訪`} aria-describedby="collection-linked-value" aria-haspopup="dialog" onClick={(event) => setPicker({ itemId: id, trigger: event.currentTarget })}>
                <span id="collection-linked-value">{selectedVisit ? [item.name, memories[item.roomId]?.title].filter(Boolean).join(' · ') : '下次想去 · 選擇到訪紀錄'}</span>
              </Button>
            </div>
            </section> : null}
          {!itemId && ids.length ? <CollectionPlaces items={currentItems} memories={memories} onEdit={(id) => { setFocusedId(id); requestAnimationFrame(() => itemHeading.current?.focus()); }} /> : null}
          {!itemId || name || city || link ? <div className="journal-visit space-y-3"><label className="journal-field">想去的地方<input id="collection-pending-name" maxLength={160} value={name} aria-invalid={invalidField === 'pending-name'} onChange={(event) => patchPending({ name: event.target.value })} /></label><label className="journal-field">城市／地區<input maxLength={120} value={city} onChange={(event) => patchPending({ city: event.target.value })} /></label>
            <div className="journal-field">或從去過的地方選擇
              <Button aria-label="或從去過的地方選擇" aria-describedby="collection-pending-value" aria-haspopup="dialog" onClick={(event) => setPicker({ pending: true, trigger: event.currentTarget })}>
                <span id="collection-pending-value">{pendingChoice?.label || '選擇到訪紀錄'}</span>
              </Button>
            </div>
            {invalidField === 'pending-name' ? <p role="alert" className="journal-error">{error}</p> : null}
            <Button onClick={add}>加入清單</Button><p className="text-xs opacity-65">也可以直接儲存收藏，一併加入這個地方。</p></div> : null}
        </fieldset>
        {error && !invalidField ? <p role="alert" className="journal-error">{error}</p> : null}
        {draftState.persistenceError ? <p role="alert" className="journal-error">{draftState.persistenceError}</p> : null}
        {!isOnline ? <p role="status">目前離線，輸入會保留為本機草稿，連線後可儲存。</p> : null}
        <div className="journal-form-footer"><Button variant="primary" type="submit" loading={busy} disabled={!isOnline}>儲存收藏</Button></div>
      </form>
    </ResponsiveBottomSheet>
    {picker ? <CollectionVisitPicker choices={choices} selected={picker.pending ? link : selectedVisit}
      onChoose={chooseVisit} onClose={() => setPicker(null)} trigger={picker.trigger} t={t} /> : null}
    <ConfirmDialog open={draftState.closeConfirmation} title="保留尚未儲存的收藏？" description={draftState.persistenceError || '輸入已備份在這個裝置，下次開啟會繼續編輯。'} confirmLabel={draftState.persistenceError ? '仍要關閉並放棄輸入' : '保留草稿並關閉'} cancelLabel="繼續編輯" onConfirm={draftState.confirmClose} onCancel={draftState.cancelClose} />
    {draftState.conflict ? <MemoryConflictDialog conflict={draftState.conflict} onResolve={(choices) => { draftState.resolveConflict(choices); setError('已合併更新，請確認後儲存收藏。'); }} onClose={draftState.cancelConflict} /> : null}
  </>;
}
