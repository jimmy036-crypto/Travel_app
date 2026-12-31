import React, { useRef, useState } from 'react';
import { ResponsiveBottomSheet } from '../../components/ResponsiveBottomSheet.jsx';
import { Button } from '../../components/ui/Button.jsx';
import { Icon } from '../../components/ui/Icon.jsx';
import { artById, coverArt } from './coverArt.js';
import { centerCrop, coverPhoto, cropStyle, panCrop, prepareCover } from './coverPhoto.js';
import { MemoryPhotos } from './MemoryPhotos.jsx';
import { isPrivateMemoryPhoto } from './journalModel.js';
import './coverEditor.css';

function CoverPreview({ children, title, crop, onCrop, disabled }) {
  const [square, setSquare] = useState(false);
  const drag = useRef(null);
  const move = (frame, dx, dy, start) => {
    const img = frame.querySelector('img');
    if (!img?.naturalWidth || disabled) return;
    onCrop(panCrop(start, frame.clientWidth, frame.clientHeight, img.naturalWidth / img.naturalHeight, dx, dy));
  };
  return <>
    <div className="cover-stage">
      <div className="cover-window" data-square={square} tabIndex={0} role="group"
        aria-label="封面預覽，拖曳或用方向鍵移動照片"
        onPointerDown={(event) => {
          if (!event.isPrimary || event.button !== 0 || disabled || event.target.closest('button')) return;
          event.currentTarget.setPointerCapture(event.pointerId);
          drag.current = { x: event.clientX, y: event.clientY, crop };
        }}
        onPointerMove={(event) => {
          const start = drag.current;
          if (!start || !event.currentTarget.hasPointerCapture(event.pointerId)) return;
          const dx = event.clientX - start.x;
          const dy = event.clientY - start.y;
          if (Math.abs(dx) + Math.abs(dy) > 2) move(event.currentTarget, dx, dy, start.crop);
        }}
        onLostPointerCapture={() => { drag.current = null; }}
        onKeyDown={(event) => {
          const direction = { ArrowLeft: [-12, 0], ArrowRight: [12, 0], ArrowUp: [0, -12], ArrowDown: [0, 12] }[event.key];
          if (!direction) return;
          event.preventDefault();
          move(event.currentTarget, ...direction, crop);
        }}>
        {children}
        <span className="cover-caption">{title}</span>
      </div>
    </div>
    <div className="cover-controls">
      <button type="button" disabled={disabled} onClick={() => setSquare(!square)}
        aria-label={square ? '預覽寬幅封面' : '預覽方形封面'}>{square ? '寬幅' : '方形'}</button>
      <input type="range" min="1" max="3" step=".01" value={crop.zoom} disabled={disabled} aria-label="封面縮放"
        aria-valuetext={`${Math.round(crop.zoom * 100)}%`}
        onChange={(event) => onCrop({ ...crop, zoom: Number(event.target.value) })} />
      <span>{Math.round(crop.zoom * 100)}%</span>
      <button type="button" aria-label="重設裁切" disabled={disabled} onClick={() => onCrop(centerCrop)}>
        <Icon name="reset" size={18} />
      </button>
    </div>
  </>;
}

export function CoverEditor({ accountUid, memory, archive, cover, suggestion, isOnline, onSave, onSaved, onCancel }) {
  const { roomId } = memory;
  const upload = useRef(null);
  const scroller = useRef(null);
  const [revision] = useState(cover?.revision || 0);
  const [choice, setChoice] = useState(cover || { kind: 'auto' });
  const [crop, setCrop] = useState(() => ({ x: cover?.x ?? 50, y: cover?.y ?? 50, zoom: cover?.zoom ?? 1 }));
  const [section, setSection] = useState(cover?.kind === 'art' || (!cover?.photo && !archive.summary?.coverPhoto) ? 'art' : 'photos');
  const [error, setError] = useState('');
  const [processing, setProcessing] = useState(false);
  const [saving, setSaving] = useState(false);
  const busy = processing || saving;
  const changedElsewhere = !saving && revision !== (cover?.revision || 0);
  const photo = coverPhoto(choice, archive.summary, accountUid, roomId);
  const art = artById[choice.artId] || suggestion;
  const photos = Object.entries(archive.photos || {}).filter(([, item]) => isPrivateMemoryPhoto(item, accountUid, roomId));
  const selectedPhoto = photos.find(([, item]) => photo && item.storagePath === photo.storagePath)?.[0];
  const select = (next) => {
    if (scroller.current?.scrollTop) {
      scroller.current.scrollTop = 0;
      scroller.current.querySelector('.cover-window')?.focus({ preventScroll: true });
    }
    setChoice(next);
    setCrop(centerCrop);
    setError('');
  };
  const adjust = (nextCrop) => {
    if (choice.kind === 'auto') {
      if (photo && !selectedPhoto) return;
      setChoice(photo ? { kind: 'archive', photoId: selectedPhoto, photo } : { kind: 'art', artId: art.id });
    }
    setCrop(nextCrop);
  };
  const loadFile = async (event) => {
    const file = event.target.files?.[0];
    event.target.value = '';
    if (!file || busy) return;
    setProcessing(true);
    setError('');
    try {
      select({ kind: 'upload', jpeg: await prepareCover(file) });
      setSection('photos');
    } catch (reason) { setError(reason.message); }
    finally { setProcessing(false); }
  };
  const save = async () => {
    if (busy || !isOnline || changedElsewhere) return;
    setSaving(true);
    setError('');
    try {
      const payload = { roomId, revision, kind: choice.kind };
      if (choice.kind !== 'auto') Object.assign(payload, crop);
      if (choice.kind === 'art') payload.artId = choice.artId;
      if (choice.kind === 'archive') payload.photoId = choice.photoId;
      if (choice.kind === 'upload' && choice.jpeg) payload.jpeg = choice.jpeg;
      await onSave(payload);
      onSaved();
    } catch (reason) {
      setSaving(false);
      setError(reason.message || '無法儲存封面，請稍後再試。');
    }
  };

  return <ResponsiveBottomSheet labelledBy="cover-title" initialFocusSelector="#cover-title"
    onClose={() => { if (!saving) onCancel(); }} panelClassName="journal-dialog cover-editor">
    <header className="cover-bar">
      <Button variant="ghost" disabled={saving} onClick={onCancel}>取消</Button>
      <h2 id="cover-title" tabIndex={-1}>更換封面</h2>
      <Button variant="primary" loading={saving} disabled={processing || !isOnline || changedElsewhere}
        onClick={save} aria-label="儲存封面">儲存</Button>
    </header>
    <div className="cover-scroll" ref={scroller}>
      <CoverPreview title={memory.title} crop={crop} onCrop={adjust} disabled={busy}>
        {choice.jpeg ? <img src={`data:image/jpeg;base64,${choice.jpeg}`} style={cropStyle(crop)} alt="新上傳的照片" draggable={false} />
          : photo ? <MemoryPhotos accountUid={accountUid} roomId={roomId} photos={{ cover: photo }} cover crop={cropStyle(crop)} />
            : <img src={art.url} style={cropStyle(crop)} alt={art.name} draggable={false} />}
      </CoverPreview>
      <div className="cover-actions">
        <span>拖曳構圖，滑動縮放</span>
        <button type="button" disabled={busy} aria-pressed={choice.kind === 'auto'} onClick={() => select({ kind: 'auto' })}>
          <Icon name={choice.kind === 'auto' ? 'checkCircle' : 'reset'} size={16} />自動選圖
        </button>
      </div>
      {cover?.kind === 'upload' && (choice.kind !== 'upload' || choice.jpeg) &&
        <p className="cover-hint" role="status">儲存後會移除舊的自訂封面，旅程原照會保留。</p>}
      {processing && <p role="status">正在處理照片…</p>}
      {(!isOnline || changedElsewhere || error) && <p role="alert" className="journal-error">
        {!isOnline ? '連線後即可儲存封面。' : changedElsewhere ? '這趟旅行的封面已更新，請關閉並重新開啟。' : error}
      </p>}
      <div role="group" className="cover-tabs" aria-label="封面來源">
        <button type="button" aria-pressed={section === 'photos'} disabled={busy} onClick={() => setSection('photos')}>旅程照片</button>
        <button type="button" aria-pressed={section === 'art'} disabled={busy} onClick={() => setSection('art')}>旅行插圖</button>
        <button type="button" disabled={busy} onClick={() => upload.current.click()}><Icon name="plus" size={16} />上傳照片</button>
        <input type="file" hidden ref={upload} aria-label="選擇封面檔案" accept="image/jpeg,image/png,image/webp,image/heic,image/heif" onChange={loadFile} />
      </div>
      <fieldset className="cover-options" disabled={busy}>
        {section === 'art' ? <div className="cover-prints">
          {[suggestion, ...coverArt.filter((print) => print !== suggestion)].map((print) =>
            <button type="button" key={print.id} aria-label={`選擇插圖：${print.name}`} aria-pressed={!photo && !choice.jpeg && print.id === art.id}
              onClick={() => select({ kind: 'art', artId: print.id })}>
              <img src={print.url} alt="" loading="lazy" />
              <span>{print.name}</span>
              {print === suggestion && <small>推薦</small>}
            </button>)}
        </div> : <>
          {choice.jpeg && <p className="cover-hint">儲存後，這張照片只用於你的個人回憶封面。</p>}
          {cover?.kind === 'upload' && <button type="button" className="cover-original" onClick={() => { select(cover); setCrop({ x: cover.x, y: cover.y, zoom: cover.zoom }); }}>
            使用原本上傳的封面
          </button>}
          {archive.loading ? <p role="status">正在讀取旅程照片…</p>
            : archive.error ? <p role="alert">{archive.error} <Button onClick={archive.retry}>重試</Button></p>
              : photos.length ? <MemoryPhotos photos={archive.photos} accountUid={accountUid} roomId={roomId} selectedId={selectedPhoto}
                onPick={(id) => select({ kind: 'archive', photoId: id, photo: archive.photos[id] })} />
                : !choice.jpeg && <p className="cover-hint">尚無已保存的旅程照片。可直接上傳，或選一張旅行插圖。</p>}
        </>}
      </fieldset>
    </div>
  </ResponsiveBottomSheet>;
}
