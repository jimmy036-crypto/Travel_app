import React, { useEffect, useRef, useState } from 'react';
import { ResponsiveBottomSheet } from '../../components/ResponsiveBottomSheet.jsx';
import { Icon } from '../../components/ui/Icon.jsx';

function TicketImage({ ticket, repository, zoom, setFailed }) {
  const [url, setUrl] = useState(ticket.url || '');
  const [status, setStatus] = useState('loading');
  const { storagePath, url: original } = ticket;
  useEffect(() => { setFailed(status === 'error'); }, [status, setFailed]);
  useEffect(() => {
    if (original) return;
    let active = true;
    repository.readAttachment({ storagePath }).then((next) => {
      if (!active) return;
      if (next?.startsWith('blob:')) setUrl(next);
      else setStatus('error');
    }).catch(() => { if (active) setStatus('error'); });
    return () => { active = false; };
  }, [storagePath, original, repository]);

  return <>
    {status !== 'loaded' ? <p role="status" className="py-3 text-sm">
      {status === 'error' ? '圖片暫時無法顯示，請關閉後重新開啟票券。' : '正在顯示票券…'}
    </p> : null}
    {url && <img src={url} alt={String(ticket.title || '票券圖片')} onLoad={() => setStatus('loaded')}
      onError={() => setStatus('error')} hidden={status === 'error'} draggable="false"
      className={`mx-auto h-auto object-contain ${zoom ? 'w-[200%] max-w-none' : 'max-h-[70dvh] w-full'}`} />}
    {ticket.memo ? <p className="mt-4 break-words text-sm leading-relaxed">{String(ticket.memo)}</p> : null}
  </>;
}

export function FullscreenTicketModal({ ticket, images = [ticket], repository, onClose, returnFocusTarget, t = {} }) {
  const [id, setId] = useState(ticket.id);
  const [zoom, setZoom] = useState(false);
  const [failed, setFailed] = useState(false);
  const swipe = useRef(null);
  const index = images.findIndex((item) => item.id === id);
  const selected = images[index];
  const turn = (delta) => {
    const next = images[index + delta];
    if (!next) return;
    setId(next.id);
    setZoom(false);
  };
  useEffect(() => {
    let stopped = false;
    let lock;
    if (navigator.wakeLock?.request) navigator.wakeLock.request('screen').then((result) => {
      if (stopped) void result.release();
      else lock = result;
    }).catch(() => {});
    return () => { stopped = true; void lock?.release(); };
  }, []);
  useEffect(() => { if (!selected) onClose(); }, [onClose, selected]);
  if (!selected) return null;
  const navigation = images.length > 1;
  const control = `flex min-h-11 min-w-11 items-center justify-center gap-1 rounded-xl border px-2 text-sm font-bold disabled:opacity-40 ${t.cardBorder || 'border-slate-300'}`;
  return (
    <ResponsiveBottomSheet testId="fullscreen-ticket-modal" labelledBy="fullscreen-ticket-title"
      onClose={onClose} returnFocusTarget={returnFocusTarget}
      panelClassName={`!max-w-none !max-h-full h-full !rounded-none min-w-0 ${t.modalBg || 'bg-white'} ${t.mainText || 'text-slate-900'}`}>
      <header className="flex shrink-0 items-start justify-between gap-3 px-4 pb-3 pt-[max(1rem,env(safe-area-inset-top))]">
        <div className="min-w-0 break-words" aria-live="polite">
          <h2 id="fullscreen-ticket-title" className="text-lg font-black">{String(selected.title)}</h2>
          <p className={`mt-1 text-sm ${t.subText || 'text-slate-600'}`}>
            {selected.offline ? '離線票券' : <>使用成員：{selected.audienceType === 'members' ? selected.assignedMembers.join('、') : String(selected.owner || '所有人')}</>}
          </p>
        </div>
        <button type="button" onClick={onClose} aria-label="關閉票券" className={control}><Icon name="close" /></button>
      </header>
      <div key={selected.id} className="min-h-0 flex-1 overflow-auto overscroll-contain px-4"
        style={{ touchAction: zoom ? 'auto' : 'pan-y pinch-zoom' }}
        onTouchStart={(event) => { swipe.current = !zoom && event.touches.length === 1 ? event.touches[0] : null; }}
        onTouchCancel={() => { swipe.current = null; }}
        onTouchEnd={(event) => {
          const start = swipe.current;
          swipe.current = null;
          if (!start || zoom || event.touches.length || !event.changedTouches.length) return;
          const end = event.changedTouches[0];
          const dx = end.clientX - start.clientX;
          if (Math.abs(dx) > Math.max(48, Math.abs(end.clientY - start.clientY) * 1.5)) turn(dx < 0 ? 1 : -1);
        }}>
        <TicketImage key={selected.url || selected.storagePath} ticket={selected} repository={repository} zoom={zoom} setFailed={setFailed} />
      </div>
      <footer className="flex items-center justify-center gap-2 px-3 pt-3 pb-[max(1rem,env(safe-area-inset-bottom))]">
        {navigation && <>
          <button type="button" aria-label="上一張票券" disabled={!index} onClick={() => turn(-1)} className={control}><Icon name="chevronLeft" /></button>
          <span className="text-sm tabular-nums">{index + 1} / {images.length}</span>
          <button type="button" aria-label="下一張票券" disabled={index === images.length - 1} onClick={() => turn(1)} className={control}><Icon name="chevronRight" /></button>
        </>}
        {!failed && <button type="button" aria-pressed={zoom} onClick={() => setZoom(!zoom)} className={control}>{zoom ? '還原' : '放大 2 倍'}</button>}
      </footer>
    </ResponsiveBottomSheet>
  );
}
