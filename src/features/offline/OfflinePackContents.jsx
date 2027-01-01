import React, { useEffect, useState } from 'react';
import { Button } from '../../components/ui/Button.jsx';
import { FullscreenTicketModal } from '../tickets/FullscreenTicketModal.jsx';
import { openPackFile, readPack } from './offlinePack.js';

export function OfflinePackContents({ accountUid, roomId }) {
  const [pack, setPack] = useState(null);
  const [opened, setOpened] = useState(null);
  useEffect(() => {
    let active = true;
    const files = [];
    readPack(accountUid, roomId).then((value) => {
      if (!active || !value) return;
      for (const file of value.files) {
        const item = openPackFile(file);
        if (item) files.push(item);
      }
      setPack({ ...value, files });
    }).catch(() => { if (active) setPack({ error: true }); });
    return () => {
      active = false;
      for (const file of files) if (file.kind === 'pdf') URL.revokeObjectURL(file.url);
    };
  }, [accountUid, roomId]);
  if (!pack) return null;
  if (pack.error) return <p className="p-4 text-sm" role="alert">無法讀取此裝置的旅行包。</p>;
  const images = pack.files.filter((file) => file.kind === 'image');
  const row = 'flex min-h-11 w-full items-center justify-between gap-3 border-b border-(--travel-border) text-left text-sm font-bold text-(--travel-link)';
  return <section className="space-y-3 border-b border-(--travel-border) p-4" data-testid="offline-pack">
    <h2 className="text-xl font-bold">離線旅行包</h2>
    <p className="text-xs text-(--travel-muted-ink)">已下載 {pack.files.length} 張票券 · {new Date(pack.savedAt).toLocaleString('zh-TW')}</p>
    {pack.hotel && <div><h3 className="font-bold">住宿資訊</h3><p className="whitespace-pre-wrap break-words">{pack.hotel}</p></div>}
    {pack.emergency && <div><h3 className="font-bold">緊急聯絡</h3><p className="whitespace-pre-wrap break-words">{pack.emergency}</p></div>}
    {pack.files.map((file) => {
      const label = <><span className="min-w-0 break-words">{[file.dayId, file.title].filter(Boolean).join(' · ')}</span>
        <span className="shrink-0">{file.kind === 'pdf' ? '開啟 PDF' : '出示'}</span></>;
      return file.kind === 'pdf'
        ? <div className="flex items-center gap-2" key={file.id}>
          <a className={row} target="_blank" rel="noopener noreferrer" href={file.url}
            aria-label={`${[file.dayId, file.title].filter(Boolean).join(' · ')} 開啟 PDF`}>{label}</a>
          <a className="inline-flex min-h-11 shrink-0 items-center rounded-xl bg-(--travel-wash) px-3 text-sm font-bold text-(--travel-link)"
            href={file.downloadUrl} download="ticket.pdf" aria-label={`下載 ${file.title} PDF`}>下載</a>
        </div>
        : <button className={row} type="button" key={file.id} onClick={() => setOpened(file)}>{label}</button>;
    })}
    {opened && <FullscreenTicketModal ticket={opened} images={images} onClose={() => setOpened(null)} />}
  </section>;
}
