import React, { useMemo, useState } from 'react';
import { Button } from '../../components/ui/Button.jsx';
import { MemoriesPage } from './MemoriesPage.jsx';
import { FootprintsPage } from './FootprintsPage.jsx';
import { CollectionsPage } from './CollectionsPage.jsx';
import { RevisitCollectionSheet } from './RevisitCollectionSheet.jsx';
import { PassportReview } from './PassportReview.jsx';
import { ShareMemoryDialog } from './ShareMemoryDialog.jsx';
import { CloneMemoryDialog } from './CloneMemoryDialog.jsx';
import { MemoryEditorLoader } from './MemoryEditorLoader.jsx';
import { ArchiveTripDialog } from './ArchiveTripDialog.jsx';
import { DeleteMemoryDialog } from './DeleteMemoryDialog.jsx';
import { MemoryDetail } from './MemoryDetail.jsx';
import { MemoryPhotos } from './MemoryPhotos.jsx';
import { useMemoryArchive, useMemoryArchiveSummaries } from './useMemoryArchive.js';
import { CoverEditor } from './CoverEditor.jsx';
import { matchCoverArt, artById } from './coverArt.js';
import { coverPhoto, cropStyle } from './coverPhoto.js';
import { buildFootprints, groupMemories, isPrivateMemoryPhoto } from './journalModel.js';
import './memories.css';
import './journalEdition.css';

function SavedMemoryDetail({ cover, suggestion, saveCover, onSaved, ...props }) {
  const archive = useMemoryArchive(props.accountUid, props.memory.roomId);
  const [choosing, setChoosing] = useState(false);
  if (choosing) return <CoverEditor accountUid={props.accountUid} memory={props.memory} archive={archive}
    cover={cover} suggestion={suggestion} isOnline={props.isOnline} onCancel={() => setChoosing(false)}
    onSave={saveCover} onSaved={() => { setChoosing(false); onSaved(); }} />;
  return <MemoryDetail {...props} archive={archive} onChangeCover={() => setChoosing(true)} />;
}

function HighlightPhoto({ accountUid, memory, selectedPhoto, onSelectPhoto }) {
  const archive = useMemoryArchive(accountUid, memory.roomId);
  const entries = Object.entries(archive.photos || {}).filter(([, photo]) => isPrivateMemoryPhoto(photo, accountUid, memory.roomId));
  const chosen = entries.find(([id]) => id === selectedPhoto) || entries[0];
  return <div className="journal-highlight-photo">
    {archive.error ? <p role="status">年度照片暫時無法讀取。<Button onClick={archive.retry}>重新讀取照片</Button></p> : null}
    {chosen ? <><MemoryPhotos accountUid={accountUid} roomId={memory.roomId} photos={{ [chosen[0]]: chosen[1] }} /><label className="journal-field">年度代表照片<select value={chosen[0]} onChange={(event) => onSelectPhoto(event.target.value)}>{entries.map(([id, photo], index) => <option key={id} value={id}>{index + 1}. {photo.name}</option>)}</select></label></> : null}
  </div>;
}

function SavedCityPhotos({ accountUid, roomId, visits }) {
  const archive = useMemoryArchive(accountUid, roomId);
  const photos = Object.fromEntries(Object.entries(archive.photos || {}).filter(([, photo]) =>
    photo.dayId && photo.itemId != null && photo.itemId !== '' && visits.some((visit) => visit.dayId === photo.dayId && String(visit.itemId) === String(photo.itemId))));
  return <MemoryPhotos accountUid={accountUid} roomId={roomId} photos={photos} />;
}

export default function TravelJournal({ accountUid, view, route = {}, navigate, onBack, journal, trips, eligibleTrips, tripListStatus, onRecordTrip, isOnline, onOpenTrip, archiveTrip, onCloseArchive, onRestore, onSignIn, t }) {
  const [editingId, setEditingId] = useState('');
  const [editingSection, setEditingSection] = useState();
  const [editingVisit, setEditingVisit] = useState('');
  const [sharing, setSharing] = useState(false);
  const [cloning, setCloning] = useState(null);
  const [deleting, setDeleting] = useState(null);
  const [revisit, setRevisit] = useState(null);
  const [error, setError] = useState('');
  const [notice, setNotice] = useState(null);
  const [busy, setBusy] = useState(false);
  const listingMemories = view === 'memories' && !route.memory && !route.review;
  const needsCovers = view === 'memories' || Boolean(route.memory);
  const fullJournal = useMemo(() => needsCovers ? groupMemories(journal.memories) : [], [journal.memories, needsCovers]);
  const groups = useMemo(() => listingMemories && route.query ? groupMemories(journal.memories, route.query) : fullJournal,
    [fullJournal, journal.memories, listingMemories, route.query]);
  const suggestions = useMemo(() => matchCoverArt(fullJournal, journal.covers), [fullJournal, journal.covers]);
  const summaryIds = listingMemories ? Object.keys(journal.memories) : [archiveTrip?.roomId, route.memory].filter(Boolean);
  const { summaries, errors } = useMemoryArchiveSummaries(accountUid, summaryIds);
  const cities = useMemo(() => editingId ? buildFootprints(journal.memories).filter((city) => !city.unassigned) : [], [journal.memories, editingId]);
  const changeRoute = navigate;
  const viewMemory = (roomId) => { setNotice(null); setError(''); changeRoute({ view: 'memories', memory: roomId }); };
  const openVisit = (room, visit) => {
    setNotice(null);
    changeRoute({ view: 'footprints', room, visit });
  };
  const collectVisit = (visit) => {
    setNotice(null);
    setRevisit({ title: visit.city ? `${visit.city}・再訪清單` : '下次想去', items: [visit] });
  };
  const collectCity = (city) => {
    setNotice(null);
    setRevisit({ title: `${city.city}・再訪清單`, items: city.visits.length ? city.visits : [{ name: city.city, city: city.city }] });
  };
  const back = onBack || navigate;
  const hasSource = (roomId) => trips.some((trip) => trip.roomId === roomId && trip.accessStatus === 'active');
  const currentMemory = journal.memories[route.memory];
  const editorTrip = editingId ? trips.find((trip) => trip.roomId === editingId) || journal.memories[editingId] : null;
  const editMemory = (roomId, section, visitId = '') => {
    setNotice(null); setEditingId(roomId); setEditingSection(section); setEditingVisit(visitId);
  };
  const preserve = async (roomId) => {
    setBusy(true); setError('');
    try { await journal.preserveMemory({ roomId, operationId: summaries[roomId]?.operationId || crypto.randomUUID() }); }
    catch (nextError) { setError(nextError.message || '保存工作尚未送出，請重試。'); }
    finally { setBusy(false); }
  };
  const archive = ({ memory, note, includeVisits }) => journal.saveMemory({
    roomId: archiveTrip.roomId,
    revision: memory?.revision || 0,
    note,
    cities: memory?.cities || {},
    visits: includeVisits ? {
      ...archiveTrip.journeyVisits,
      ...Object.fromEntries(Object.entries(memory?.visits || {}).map(([id, visit]) => [
        id, { ...visit, note: visit.note || archiveTrip.journeyVisits?.[id]?.note || '' },
      ])),
    } : memory?.visits || {},
    firsts: memory?.firsts || {},
    archived: true,
  });
  const restore = async (memory) => {
    if (busy) return;
    setBusy(true); setError('');
    try {
      await journal.saveMemory({ ...memory, note: memory.note || '', cities: memory.cities || {}, visits: memory.visits || {}, firsts: memory.firsts || {}, archived: false });
      onRestore?.(memory.roomId); setNotice({ message: '已還原到首頁，保存的回憶仍保留。', view, showHome: true }); changeRoute({ memory: '' });
    } catch (nextError) { setError(nextError.message); }
    finally { setBusy(false); }
  };
  const renderCover = (memory, options) => {
    if (options?.selectable) return <HighlightPhoto key={memory.roomId} accountUid={accountUid} memory={memory} selectedPhoto={route.photo} onSelectPhoto={(photo) => changeRoute({ photo })} />;
    const preference = journal.covers?.[memory.roomId];
    const photo = coverPhoto(preference, summaries[memory.roomId], accountUid, memory.roomId);
    return photo ? <MemoryPhotos accountUid={accountUid} roomId={memory.roomId} photos={{ cover: photo }}
      cover crop={cropStyle(preference)} /> : null;
  };
  const finishEdit = () => {
    setNotice({ message: `已儲存「${editorTrip.title}」的回憶。`, view, roomId: route.memory });
    setEditingId('');
  };
  const common = { memories: journal.memories, trips, t, isOnline, onOpenTrip, onEdit: editMemory, onOpenMemory: viewMemory };
  return <div className="journal journal-edition" data-tone={t?.isLight === false ? 'dark' : 'light'}>
    {view !== 'trips' ? <>
      {!accountUid ? <div className="journal-notice">使用 Google 登入，即可在自己的帳號保存旅行回憶與足跡。{onSignIn ? <Button onClick={onSignIn}>登入並保存回憶</Button> : null}</div>
        : journal.loading ? <p role="status" className="journal-notice">正在載入你的旅行回憶…</p>
          : journal.error ? <div role="alert" className="journal-error">{journal.error}<Button onClick={journal.retry}>重新載入回憶</Button></div>
            : <>
              {error && !currentMemory ? <p role="alert" className="journal-error mb-4">{error}</p> : null}
              {notice?.view === view && !route.memory && !notice.roomId ? <p role="status" className="journal-notice journal-receipt mb-4">{notice.message}{notice.showHome && <Button onClick={() => changeRoute({ view: 'trips', memory: '' })}>回到首頁</Button>}<Button onClick={() => setNotice(null)}>關閉提示</Button></p> : null}
              {listingMemories ?
                <MemoriesPage groups={groups} covers={journal.covers} suggestions={suggestions}
                  {...common} eligibleTrips={eligibleTrips} tripListStatus={tripListStatus} onRecordTrip={onRecordTrip}
                  onOpenTrips={() => changeRoute({ view: 'trips', memory: '' })} onView={viewMemory}
                  onReview={Object.keys(journal.memories).length ? () => changeRoute({ review: '1' }) : undefined}
                  archiveSummaries={summaries} archiveErrors={errors} query={route.query || ''}
                  onQueryChange={(query) => changeRoute({ query }, { replace: true })} renderCover={renderCover}
                /> : null}
              {view === 'memories' && route.review && !route.memory ? <PassportReview {...common} collections={journal.collections} onBack={() => changeRoute({ review: '' })} onShare={() => setSharing(true)} onOpenCity={(city) => changeRoute({ view: 'footprints', city })} onOpenCollection={(collection) => changeRoute({ view: 'collections', collection })} selectedYear={route.year} onYearChange={(year) => changeRoute({ year: String(year), highlight: '', photo: '' }, { replace: true })} selectedHighlight={route.highlight} onHighlightChange={(highlight) => changeRoute({ highlight, photo: '' }, { replace: true })} renderCover={renderCover} /> : null}
              {view === 'footprints' ? <FootprintsPage {...common} route={route} onRoute={changeRoute} onBack={back}
                onOpenMemories={() => changeRoute({ view: 'memories' })} onCollectVisit={collectVisit} onCollectCity={collectCity}
                renderPhotos={(roomId, visits) => visits.some((visit) => visit.dayId && visit.itemId != null)
                  ? <SavedCityPhotos accountUid={accountUid} roomId={roomId} visits={visits} /> : null} /> : null}

              {route.memory && !currentMemory && !deleting ? <p role="status" className="journal-notice">這份個人回憶目前不存在。<Button onClick={() => changeRoute({ memory: '' })}>返回回憶列表</Button></p> : null}
            </>}
    </> : null}
    {accountUid && !journal.loading && !journal.error && view === 'collections' ? <CollectionsPage
      accountUid={accountUid} collections={journal.collections} memories={journal.memories} onSave={journal.saveCollection}
      onOpenVisit={openVisit} selectedCollectionId={route.collection} isOnline={isOnline} t={t}
      onSelectCollection={(collection) => changeRoute({ collection: collection || '', status: '', query: '', page: '' })}
      browse={route} onBrowse={(patch) => changeRoute(patch, { replace: true })} /> : null}
    {revisit && view === 'footprints' && accountUid ? <RevisitCollectionSheet accountUid={accountUid} collections={journal.collections} memories={journal.memories} incoming={revisit} onSave={journal.saveCollection} onClose={() => setRevisit(null)} onSaved={(title) => setNotice({ view, message: `已加入「${title}」。` })} isOnline={isOnline} t={t} /> : null}
    {currentMemory && !editingId && !deleting && !cloning && view !== 'trips' ? <SavedMemoryDetail
      key={`${accountUid}:${currentMemory.roomId}`} cover={journal.covers?.[currentMemory.roomId]}
      suggestion={suggestions.get(currentMemory.roomId) || artById.railway} saveCover={journal.saveCover}
      onSaved={() => setNotice({ message: '封面已更新', view, roomId: route.memory })} savedMessage={notice?.roomId === route.memory ? notice?.message : undefined} accountUid={accountUid} memory={currentMemory} canReadSource={hasSource(currentMemory.roomId)} isOnline={isOnline} busy={busy} error={error} onPreserve={() => preserve(currentMemory.roomId)} onClose={() => { setNotice(null); back({ memory: '' }); }} onEdit={editMemory} onRestore={restore} onClone={setCloning} onDelete={setDeleting} onOpenTrip={onOpenTrip} t={t} /> : null}
    {archiveTrip ? <ArchiveTripDialog key={`${accountUid}:${archiveTrip.roomId}`} trip={archiveTrip} memory={journal.memories[archiveTrip.roomId]}
      summary={summaries[archiveTrip.roomId]} loading={journal.loading} loadError={journal.error} onRetry={journal.retry} onArchive={archive}
      onPreserve={() => journal.preserveMemory({ roomId: archiveTrip.roomId, operationId: summaries[archiveTrip.roomId]?.operationId || crypto.randomUUID() })}
      onClose={onCloseArchive} onView={(roomId) => { onCloseArchive(); viewMemory(roomId); }}
      onEdit={(roomId) => { onCloseArchive(); viewMemory(roomId); editMemory(roomId); }} isOnline={isOnline} t={t} /> : null}
    {editorTrip ? <MemoryEditorLoader
      key={editorTrip.roomId} accountUid={accountUid} memories={journal.memories} cities={cities}
      trip={editorTrip} memory={journal.memories[editorTrip.roomId]} canReadSource={hasSource(editorTrip.roomId)}
      initialSection={editingSection} initialVisitId={editingVisit} onSave={journal.saveMemory} onSaved={finishEdit}
      onClose={() => editMemory('')} isOnline={isOnline} t={t}
    /> : null}
    {sharing ? <ShareMemoryDialog memories={journal.memories} onClose={() => setSharing(false)} t={t} /> : null}
    {cloning ? <CloneMemoryDialog accountUid={accountUid} memory={cloning} source={cloning} onClone={journal.cloneTrip} onClose={() => setCloning(null)} onOpenTrip={onOpenTrip} isOnline={isOnline} t={t} /> : null}
    {deleting ? <DeleteMemoryDialog accountUid={accountUid} memory={deleting} onDelete={journal.deleteMemory} onClose={() => { setDeleting(null); changeRoute({ memory: '' }); }} t={t} /> : null}
  </div>;
}
