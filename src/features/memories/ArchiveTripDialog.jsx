import React, { useCallback, useEffect, useRef, useState } from 'react';
import { ResponsiveBottomSheet } from '../../components/ResponsiveBottomSheet.jsx';
import { Button } from '../../components/ui/Button.jsx';
import { ConfirmDialog } from '../../components/ui/ConfirmDialog.jsx';
import { MemoryPostcard } from './MemoryPostcard.jsx';
import { PreservationStatus } from './PreservationStatus.jsx';
import './archive-dialog.css';

export function ArchiveTripDialog({ trip, memory, summary, onArchive, onPreserve, onClose, onView, onEdit, onRetry, isOnline, loading, loadError, t = {} }) {
  const [includeVisits, setIncludeVisits] = useState(true);
  const [edit, setEdit] = useState(null);
  const [conflictingMemory, setConflictingMemory] = useState(null);
  const [busy, setBusy] = useState(false);
  const [saved, setSaved] = useState(null);
  const [preservation, setPreservation] = useState(null);
  const [error, setError] = useState('');
  const [confirmDiscard, setConfirmDiscard] = useState(false);
  const submitting = useRef(false);
  const heading = useRef(null);

  const latest = (conflictingMemory?.revision || 0) > (memory?.revision || 0) ? conflictingMemory : memory;
  const remoteNote = latest?.note || '';
  const note = edit?.text ?? remoteNote;
  const conflict = edit && edit.base !== remoteNote && edit.text !== remoteNote;
  const done = Boolean(saved);
  const dirty = !done && Boolean(edit) && note.trim() !== remoteNote;
  const readable = done && !loading && !loadError && memory?.roomId === trip.roomId && memory.revision >= saved.revision;
  const photoStatus = summary || preservation?.summary;
  const canArchive = isOnline && !loading && !loadError && !conflict;

  useEffect(() => {
    if (done) heading.current?.focus();
  }, [done]);

  useEffect(() => {
    if (!dirty) return undefined;
    const protect = (event) => { event.preventDefault(); event.returnValue = ''; };
    window.addEventListener('beforeunload', protect);
    return () => window.removeEventListener('beforeunload', protect);
  }, [dirty]);

  const close = () => {
    if (submitting.current && !done) return;
    if (dirty) setConfirmDiscard(true);
    else onClose();
  };
  const continueWriting = useCallback(() => setConfirmDiscard(false), []);

  const archive = async () => {
    if (!canArchive || submitting.current || done) return;
    submitting.current = true;
    setBusy(true);
    setError('');
    try {
      const result = await onArchive({ memory: latest, note: note.trim(), ...(trip.journeyVisits && { includeVisits }) });
      setSaved(result.memory);
    } catch (problem) {
      submitting.current = false;
      if (String(problem.code).endsWith('aborted') && problem.details?.current) setConflictingMemory(problem.details.current);
      setError(problem.message || '尚未收進回憶，請重試。');
      return;
    } finally {
      setBusy(false);
    }
    try {
      const result = await onPreserve();
      setPreservation({ summary: result.summary });
    } catch {
      setPreservation({ error: '行程與照片的保存進度尚未確認。請在「查看回憶」中確認或重試。' });
    }
  };

  return <><ResponsiveBottomSheet
    onClose={close}
    labelledBy="archive-trip-title" initialFocusSelector="#archive-trip-title"
    panelClassName={`journal-dialog archive-dialog ${t.isLight === false ? 'bg-slate-950 text-slate-100' : 'bg-white text-slate-900'}`}
    testId="archive-trip-dialog"
  >
    <div className="journal-form archive-dialog-body">
      <MemoryPostcard stamped={done} />
      <div className="archive-dialog-content">
        <header className="archive-dialog-header">
          <h2 id="archive-trip-title" ref={heading} tabIndex={-1}>{done ? '回憶已收好' : '把這趟旅行收好'}</h2>
          <p>{saved?.title || trip.title}</p>
        </header>
        {done ? <>
          {saved.note ? <blockquote className="archive-receipt-note">{saved.note}</blockquote> : null}
          {preservation?.error && photoStatus?.state !== 'complete' ? <p role="alert" className="journal-error">{preservation.error}</p>
            : photoStatus ? <PreservationStatus summary={photoStatus} />
              : <p role="status" className="archive-copy-status">正在準備行程與照片副本…</p>}
          {!readable && (loadError ? <div className="journal-error" role="alert">{loadError} <Button onClick={onRetry}>重新載入回憶</Button></div>
            : <p role="status" className="archive-copy-status">正在同步回憶清單，你也可以先按「完成」。</p>)}
          <div className="archive-dialog-actions">
            <Button variant="primary" disabled={!readable} onClick={() => onView(trip.roomId)}>查看回憶</Button>
            {onEdit ? <Button disabled={!readable} onClick={() => onEdit(trip.roomId)}>補上足跡</Button> : null}
            <Button variant="ghost" onClick={onClose}>完成</Button>
          </div>
        </> : <>
          <p className="archive-dialog-description">旅程會從你的首頁移到回憶，旅伴仍可使用原行程。行程與照片另存副本。</p>
          {Object.keys(trip.journeyVisits || {}).length > 0 && <label className="flex min-h-11 items-center gap-2">
            <input type="checkbox" checked={includeVisits} disabled={busy} onChange={e => setIncludeVisits(e.target.checked)} />
            帶入本機到訪、跳過與筆記（保留已存足跡）
          </label>}
          <label className="journal-field">一句旅行感想（選填）
            <textarea rows={2} maxLength={3000} placeholder="最想記住哪個瞬間？" value={note}
              disabled={busy || loading || Boolean(loadError)}
              onChange={(event) => {
                setEdit({ base: edit?.base ?? remoteNote, text: event.target.value });
                setError('');
              }} />
          </label>
          {conflict ? <div className="archive-note-conflict">
            <p role="alert">另一個畫面更新了這段感想，請選擇要收進回憶的版本。</p>
            <blockquote>{remoteNote || '（雲端感想留白）'}</blockquote>
            <div className="journal-actions">
              <Button onClick={() => { setEdit(null); setError(''); }}>保留雲端感想</Button>
              <Button onClick={() => { setEdit({ base: remoteNote, text: note }); setError(''); }}>使用我的感想</Button>
            </div>
          </div> : error || loadError ? <p className="journal-error" role="alert">{error || loadError}</p> : null}
          <div role="status" aria-atomic="true" className="archive-copy-status">
            {!isOnline ? '恢復連線後即可收進回憶。' : loading ? '正在載入你的回憶…' : busy ? '正在收好回憶…' : ''}
          </div>
          <div className="archive-dialog-actions">
            <Button variant="primary" loading={busy} disabled={!canArchive} onClick={archive}>收好這趟旅行</Button>
            <Button variant="ghost" onClick={close} disabled={busy}>取消</Button>
          </div>
        </>}
      </div>
    </div>
  </ResponsiveBottomSheet>
    <ConfirmDialog open={confirmDiscard} title="放棄這段感想？" description="這段感想還沒儲存。"
      confirmLabel="放棄感想" cancelLabel="繼續寫" onConfirm={onClose} onCancel={continueWriting} danger />
  </>;
}
