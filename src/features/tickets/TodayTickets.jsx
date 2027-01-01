import React, { useState } from 'react';
import { createPortal } from 'react-dom';
import { Icon } from '../../components/ui/Icon.jsx';
import { FullscreenTicketModal } from './FullscreenTicketModal.jsx';
import { filterTicketsForView, getTicketLaunchAction, normalizeTicket, TICKET_TYPES } from './ticketModel.js';

function launch(ticket) {
  if (ticket.ticketType === TICKET_TYPES.ATTACHMENT && ticket.storagePath) {
    return { mode: ticket.attachmentKind === 'image' ? 'fullscreen-image' : 'protected' };
  }
  return getTicketLaunchAction(ticket);
}

export function TodayTickets({ tickets = [], members, activeMember, dayId, placeId, onWallet, onOpenAttachment, openingTicketId, repository, t }) {
  const [viewer, setViewer] = useState(null);
  const [expanded, setExpanded] = useState(false);
  const mine = filterTicketsForView(tickets.map((entry) => normalizeTicket(entry, { members })),
    activeMember ? { type: 'member', member: activeMember } : { type: 'common' });
  const linked = (entry) => Boolean(placeId && entry.placeId === String(placeId));
  const today = mine.filter((entry) => entry.dayId === dayId)
    .sort((a, b) => Number(linked(b)) - Number(linked(a)) || (a.usageTime || '99').localeCompare(b.usageTime || '99'));
  const images = today.filter((entry) => launch(entry).mode === 'fullscreen-image')
    .map((entry) => entry.storagePath ? { ...entry, url: '' } : entry);
  const opened = images.find((entry) => entry.id === viewer?.id);
  const undated = mine.filter((entry) => !entry.dayId).length;
  if (!today.length && !undated) return null;
  const rows = expanded ? today : today.slice(0, 2);
  const row = 'flex w-full min-h-11 items-center gap-2 rounded-xl bg-(--travel-wash) px-3 py-2 text-left text-sm font-bold text-(--travel-link)';
  return <section className="grid min-w-0 gap-1.5" aria-label="當日票券" data-testid="today-tickets">
    {rows.map((entry) => {
      const { mode, url } = launch(entry);
      const label = <>
        <Icon name="ticket" size={17} className="shrink-0" />
        <span className="min-w-0 flex-1 truncate">{[entry.usageTime, entry.title].filter(Boolean).join(' · ')}</span>
        <span className="shrink-0">{openingTicketId === entry.id ? '開啟中…'
          : mode === 'manual' || mode === 'invalid' ? '票券夾'
            : linked(entry) ? '本站出示' : '出示'}</span>
      </>;
      if (url && mode !== 'fullscreen-image') return <a key={entry.id} className={row} target="_blank" rel="noopener noreferrer" href={url}>{label}</a>;
      return <button type="button" key={entry.id} disabled={entry.id === openingTicketId} className={row}
        onClick={(event) => {
          if (mode === 'fullscreen-image') {
            setViewer({ id: entry.id, trigger: event.currentTarget });
          } else if (mode === 'protected') onOpenAttachment(entry);
          else onWallet();
        }}>{label}</button>;
    })}
    {today.length > 2 && <button type="button" className="min-h-11 text-sm font-bold text-(--travel-link)"
      aria-expanded={expanded} onClick={() => setExpanded(!expanded)}>
      {expanded ? '收合票券' : `另有 ${today.length - 2} 張當日票券`}
    </button>}
    {undated > 0 && <button type="button" className="min-h-11 text-sm text-(--travel-muted-ink)" onClick={onWallet}>未指定日期 · {undated} 張</button>}
    {opened && createPortal(<FullscreenTicketModal ticket={opened} images={images} repository={repository} t={t}
      onClose={() => setViewer(null)} returnFocusTarget={viewer.trigger} />, document.body)}
  </section>;
}
