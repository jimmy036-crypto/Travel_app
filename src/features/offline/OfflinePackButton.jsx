import React, { useEffect, useRef, useState } from 'react';
import { createPortal } from 'react-dom';
import { ResponsiveBottomSheet } from '../../components/ResponsiveBottomSheet.jsx';
import { Button } from '../../components/ui/Button.jsx';
import { Icon } from '../../components/ui/Icon.jsx';
import { canSaveOffline, clearPack, loadTicketFile, savePack, syncPackFiles } from './offlinePack.js';
import { setPackReservation } from './offlineTripCache.js';

// Keep the wallet lightweight after saving. The full files are read only by the offline viewer.
function summary(pack) {
  return pack && { ...pack, files: pack.files.map(({ id }) => ({ id })) };
}

export function OfflinePackButton({ tickets, offline }) {
  const { accountUid, roomId } = offline;
  const [open, setOpen] = useState(false);
  const [state, setState] = useState(null);
  const eligible = tickets.filter((item) => canSaveOffline(item, roomId));
  const version = JSON.stringify([accountUid, roomId, eligible.map(({ id, updatedAt, attachmentKind }) => ({ id, updatedAt, attachmentKind }))]);
  const current = state?.version === version ? state : null;

  useEffect(() => {
    let active = true;
    const [uid, room, items] = JSON.parse(version);
    syncPackFiles(uid, room, items).then((pack) => {
      if (active) setState({ version, pack: summary(pack) });
    }).catch(() => {
      if (active) setState({ version, error: true });
    });
    return () => { active = false; };
  }, [version]);

  return <>
    <Button onClick={() => setOpen(true)} size="sm" variant="ghost"
      className="mt-2 text-(--travel-link)" leadingIcon={<Icon name="download" size={16} />}>
      離線旅行包{current?.pack && ` · 已保存 ${current.pack.files.length} 張票券`}
    </Button>
    {open && createPortal(<PackEditor key={version} state={current} eligible={eligible} excluded={tickets.length - eligible.length}
      offline={offline} onClose={() => setOpen(false)} onChange={(pack) => setState({ version, pack: summary(pack) })} />, document.body)}
  </>;
}

function PackEditor({ state, eligible, excluded, offline, onClose, onChange }) {
  const { roomId, accountUid, repository, snapshot, isOnline } = offline;
  const [error, setError] = useState('');
  const [result, setResult] = useState('');
  const [busy, setBusy] = useState(false);
  const [confirmClear, setConfirmClear] = useState(false);
  const active = useRef(true);
  const saved = state?.pack;
  const selected = new Set(saved?.files.map((file) => file.id));
  useEffect(() => {
    active.current = true;
    return () => { active.current = false; };
  }, []);

  const download = async (event) => {
    event.preventDefault();
    if (busy || !isOnline) return;
    const values = new FormData(event.currentTarget);
    const ids = new Set(values.getAll('ticket'));
    setBusy(true);
    setError('');
    setResult('');
    try {
      const files = [];
      for (const ticket of eligible) {
        if (!active.current) return;
        if (ids.has(ticket.id)) files.push(await loadTicketFile(ticket, roomId, repository));
      }
      if (!active.current) return;
      const snapshotSaved = repository.writeOfflineSnapshot(snapshot);
      if (snapshotSaved?.reason === 'pack-limit') {
        setError('此帳號已保存 3 份旅行包。請先到另一趟旅程的票券夾移除一份，再下載。');
        return;
      }
      if (!snapshotSaved?.ok) throw new Error('行程無法在此裝置保存。');
      const pack = {
        files, savedAt: Date.now(),
        hotel: String(values.get('hotel')).trim(),
        emergency: String(values.get('emergency')).trim(),
      };
      const reservation = setPackReservation(accountUid, roomId, true);
      if (!reservation.ok) throw new Error('無法保留行程。');
      try {
        await savePack(accountUid, roomId, pack);
      } catch (reason) {
        if (!reservation.alreadyReserved) setPackReservation(accountUid, roomId, false);
        throw reason;
      }
      if (!active.current) return;
      onChange(pack);
      setResult(`已保存行程與 ${files.length} 張票券。離線時從旅程大廳開啟。`);
    } catch {
      setError('未完成下載，請確認連線、票券權限與裝置空間後再試。');
    } finally { setBusy(false); }
  };

  const clear = async () => {
    if (!confirmClear) { setConfirmClear(true); return; }
    setBusy(true);
    try {
      await clearPack(accountUid, roomId);
      if (!setPackReservation(accountUid, roomId, false).ok) throw new Error('無法更新離線資料。');
      onChange(null);
      onClose();
    } catch {
      setError('清除失敗，請再試一次。');
      setBusy(false);
    }
  };

  const input = 'mt-1 w-full rounded-xl border border-(--travel-border) bg-(--travel-canvas) px-3 py-3 font-normal';
  return <ResponsiveBottomSheet labelledBy="pack-title" onClose={onClose}
    panelClassName="bg-(--travel-surface) text-(--travel-ink)">
    <div className="flex shrink-0 items-center justify-between border-b border-(--travel-border) px-4 py-2">
      <h2 id="pack-title" className="text-lg font-bold">離線旅行包</h2>
      <Button variant="ghost" size="icon" aria-label="關閉離線旅行包" onClick={onClose}><Icon name="close" /></Button>
    </div>
    {!state ? <p className="p-4" role="status">讀取中…</p> : state.error ?
      <p className="p-4" role="alert">此瀏覽器無法存取離線旅行包，請確認儲存設定。</p> :
      <form className="flex min-h-0 flex-col text-sm" onSubmit={download}>
        <fieldset key={saved?.savedAt} disabled={busy} className="min-h-0 space-y-4 overflow-y-auto overscroll-contain p-4">
          <p className="flex items-center gap-2 text-(--travel-link)">
            <Icon name="checkCircle" size={17} />包含每日行程、地址與備註
          </p>
          <label className="block font-bold">住宿資訊（選填）
            <textarea className={input} name="hotel" maxLength={600} rows={2} defaultValue={saved?.hotel} placeholder="飯店名稱、地址、入住時間" />
          </label>
          <label className="block font-bold">緊急聯絡（選填）
            <textarea className={input} name="emergency" maxLength={500} rows={2} defaultValue={saved?.emergency} placeholder="聯絡人與電話" />
          </label>
          <section>
            <h3 className="font-bold">我的與共同票券 · {eligible.length} 張可下載</h3>
            {eligible.map((entry) => <label key={entry.id} className="flex min-h-11 items-center gap-2 border-b border-(--travel-border)">
              <input type="checkbox" name="ticket" value={entry.id} defaultChecked={selected.has(entry.id)}
                className="size-5 shrink-0 accent-(--travel-brand-600)" />
              <span className="min-w-0 flex-1 break-words">{entry.title}</span>
              <span className="text-xs">{entry.attachmentKind === 'pdf' ? 'PDF' : '圖片'}</span>
            </label>)}
            {excluded > 0 && <p className="mt-2 text-(--travel-rust)">另有 {excluded} 張需連線或另開 App，請事先備妥。</p>}
          </section>
          <p className="text-sm text-(--travel-muted-ink)">僅存於此裝置，登出或清除離線資料時移除。請勿在共用裝置保存。</p>
          {saved && <Button variant="ghost" className="text-(--travel-rust)" onClick={clear}>
            {confirmClear ? '確認移除住宿、聯絡與票券副本' : '移除本機旅行包'}
          </Button>}
        </fieldset>
        <footer className="shrink-0 space-y-2 border-t border-(--travel-border) p-4 pb-[max(1rem,env(safe-area-inset-bottom))]">
          {!isOnline && <p role="status">請在連線後下載。</p>}
          {error && <p role="alert">{error}</p>}
          {result && <p role="status">{result}</p>}
          <Button type="submit" loading={busy} disabled={!isOnline} variant="primary" className="w-full">
            {busy ? '處理中…' : saved ? '更新旅行包' : '下載至此裝置'}
          </Button>
        </footer>
      </form>}
  </ResponsiveBottomSheet>;
}
