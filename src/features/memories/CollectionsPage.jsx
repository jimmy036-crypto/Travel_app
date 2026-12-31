import React, { useMemo, useState } from 'react';
import { Button } from '../../components/ui/Button.jsx';
import { Icon } from '../../components/ui/Icon.jsx';
import { ResponsiveBottomSheet } from '../../components/ResponsiveBottomSheet.jsx';
import { collectionProgress } from './journalModel.js';
import { CollectionEditor } from './CollectionEditor.jsx';

import { CollectionPlaces } from './CollectionPlaces.jsx';
import { RevisitCollectionSheet } from './RevisitCollectionSheet.jsx';
import { activeCollections, PAGE_SIZE } from './collectionModel.js';
import './collections.css';

function CollectionsContent({ accountUid, collections = {}, memories = {}, onSave, isOnline = true, t = {}, selectedCollectionId, onSelectCollection, onOpenVisit, browse, onBrowse }) {
  const [editing, setEditing] = useState(null);
  const [incoming, setIncoming] = useState(null);
  const [localSelected, setLocalSelected] = useState('');
  const [localQuery, setLocalQuery] = useState('');
  const listQuery = browse?.listQuery ?? localQuery;
  const setListQuery = (value) => onBrowse ? onBrowse({ listQuery: value }) : setLocalQuery(value);
  const [notice, setNotice] = useState('');
  const [showWishlist, setShowWishlist] = useState(false);
  const [wishlistLimit, setWishlistLimit] = useState(PAGE_SIZE);
  const [deleting, setDeleting] = useState(null);
  const [error, setError] = useState('');
  const [busy, setBusy] = useState(false);
  const active = activeCollections(collections);
  const listLimitReached = Object.keys(collections).length >= 100;
  const reading = active.find((collection) => collection.id === (selectedCollectionId ?? localSelected));
  const query = listQuery.trim().toLocaleLowerCase();
  const visible = active.filter((collection) => [collection.title, ...Object.values(collection.items || {}).flatMap((item) => [item.name, item.city])]
    .some((value) => String(value || '').toLocaleLowerCase().includes(query)));
  const selectCollection = (id) => { setLocalSelected(id); onSelectCollection?.(id); };
  const wishlist = useMemo(() => Object.entries(memories).flatMap(([roomId, memory]) =>
    Object.entries(memory.visits || {}).filter(([, visit]) => visit.status === 'wishlist').map(([visitId, visit]) => ({
      roomId, visitId, visit, title: memory.title,
    }))), [memories]);
  return <section className="collection-page" aria-label="旅行收藏">
    {notice ? <p role="status" className="journal-notice journal-receipt">{notice}
      <Button size="sm" variant="ghost" onClick={() => setNotice('')}>關閉提示</Button>
    </p> : null}
    <div className="collection-spread" data-reading={Boolean(reading)}>
    <div className="collection-directory">
    <div className="journal-heading collection-page-heading"><h2 id="collections-title">我的收藏</h2><Button variant="primary" aria-label="建立主題收藏" disabled={listLimitReached} leadingIcon={<Icon name="plus" size={18} />} onClick={() => setEditing({ collection: { id: crypto.randomUUID(), revision: 0, title: '', items: {} } })}>建立主題</Button></div>
    {listLimitReached && <p className="journal-help">清單數量已達上限，可繼續整理既有收藏。</p>}
    {error ? <p role="alert" className="journal-error">{error}</p> : null}
    {active.length ? <label className="journal-field"><span className="sr-only">搜尋收藏清單</span><input type="search" value={listQuery} onChange={(e) => setListQuery(e.target.value)} placeholder="搜尋清單、地點或城市" /></label> : null}
    {!active.length && !listLimitReached ? <p className="journal-notice">還沒有收藏。建立清單，收下想去的地方。</p> : active.length > 0 && !visible.length ? <p role="status">找不到符合的收藏清單</p> : null}
    <div className="collection-index">{visible.map((collection) => {
      const progress = collectionProgress(collection, memories);
      const preview = Object.values(collection.items || {}).slice(0, 3).map((item) => item.name).join('、');
      return <article className="collection-index-row" key={collection.id}>
        <div className="collection-art" aria-hidden="true" />
        <div className="collection-index-info">
          <div>
            <h3>{collection.title}</h3>
            {preview && <p className="collection-preview">{preview}</p>}
            <p>已去過 {progress.visited} / {progress.total} · 下次想去 {progress.wishlist}</p>
          </div>
          <button type="button" className="collection-open" aria-label="查看收藏" data-journal-focus={`collection:${collection.id}`} onClick={() => selectCollection(collection.id)}>
            <Icon name="chevronRight" size={18} />
          </button>
          <progress className="journal-collection-progress" value={progress.visited} max={progress.total || 1} aria-label={`${collection.title}完成比例`} />
        </div>
        <div className="journal-collection-actions">
          <Button variant="ghost" size="icon" aria-label="編輯收藏" title="編輯收藏" onClick={() => setEditing({ collection })}><Icon name="edit" size={17} /></Button>
          <Button variant="ghost" size="icon" aria-label="刪除收藏" title="刪除收藏" onClick={() => { setNotice(''); setDeleting(collection); }} disabled={!isOnline}><Icon name="trash" size={17} /></Button>
        </div>
      </article>;
    })}</div>
    {wishlist.length ? <div className="collection-suggestions">
      <button type="button" aria-expanded={showWishlist} aria-controls="collection-suggestions" onClick={() => { setShowWishlist(!showWishlist); setWishlistLimit(PAGE_SIZE); }}>
        旅行中留待下次（{wishlist.length}）
      </button>
      {showWishlist ? <section id="collection-suggestions" aria-label="旅行中留待下次的地方">
        <ul>{wishlist.slice(0, wishlistLimit).map(({ roomId, visitId, visit, title }) => <li key={JSON.stringify([roomId, visitId])}>
          <button className="journal-text-action" type="button" onClick={() => setIncoming({ title: visit.city ? `${visit.city}・下次想去` : '下次想去', items: [{ name: visit.name, city: visit.city || '', roomId, visitId }] })}>{visit.name} · {title}</button>
        </li>)}</ul>
        {wishlistLimit < wishlist.length ? <Button onClick={() => setWishlistLimit(wishlistLimit + PAGE_SIZE)}>載入更多待收藏地點</Button> : null}
      </section> : null}
    </div> : null}
    </div>
    {reading ? <section className="collection-reading" aria-labelledby="collection-reading-title">
      <button className="collection-back" type="button" aria-label="關閉收藏" onClick={() => selectCollection('')}><Icon name="arrowLeft" size={17} />返回收藏</button>
      <div className="collection-reading-heading"><h2 id="collection-reading-title">{reading.title}</h2><Icon name="bookmark" size={26} /></div>
      <CollectionPlaces key={reading.id} items={reading.items} memories={memories} onOpenVisit={onOpenVisit} onEdit={(itemId) => setEditing({ collection: reading, itemId })} browse={browse} onBrowse={onBrowse} />
      <button type="button" className="journal-text-action" onClick={() => setEditing({ collection: reading })}>整理這份收藏</button></section> : null}
    </div>
    {incoming ? <RevisitCollectionSheet accountUid={accountUid} incoming={incoming} collections={collections} memories={memories} isOnline={isOnline} t={t} onSave={onSave} onSaved={(title) => setNotice(`已收藏到「${title}」。`)} onClose={() => setIncoming(null)} /> : null}
    {editing ? <CollectionEditor key={editing.collection.id} accountUid={accountUid} collection={editing.collection} latestCollection={collections[editing.collection.id]} itemId={editing.itemId} memories={memories} onSave={onSave} onSaved={(title) => setNotice(`已儲存「${title}」。`)} onClose={() => setEditing(null)} isOnline={isOnline} t={t} /> : null}
    {deleting ? <ResponsiveBottomSheet onClose={() => { if (!busy) setDeleting(null); }} labelledBy="delete-collection-title" panelClassName={`journal-dialog ${t.modalBg || 'bg-white text-slate-900'}`}><div className="journal-form"><h2 id="delete-collection-title">刪除「{deleting.title}」？</h2><p>只刪除這份收藏清單，旅行回憶與到訪紀錄會保留。</p><div className="flex gap-2"><Button disabled={busy} onClick={() => setDeleting(null)}>取消</Button><Button variant="danger" loading={busy} onClick={async () => {
      setBusy(true); setError(''); try { await onSave({ ...deleting, items: deleting.items || {}, deleted: true }); setDeleting(null); } catch (nextError) { setError(nextError.message); setDeleting(null); } finally { setBusy(false); }
    }}>確認刪除收藏</Button></div></div></ResponsiveBottomSheet> : null}
  </section>;
}

export function CollectionsPage(props) { return <CollectionsContent key={props.accountUid || ''} {...props} />; }
