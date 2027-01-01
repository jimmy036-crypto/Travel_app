import React, { useId, useMemo, useRef, useState } from 'react';
import { Button } from '../../components/ui/Button.jsx';
import { Icon } from '../../components/ui/Icon.jsx';
import { OfflinePackButton } from '../offline/OfflinePackButton.jsx';

import {
  TICKET_AUDIENCE_TYPES,
  TICKET_TYPES,
  deriveTicketUsageDate,
  filterTicketsForView,
  getTicketLaunchAction,
  normalizeTicket,
  normalizeTicketHttpUrl,
} from './ticketModel.js';

const trimText = (value) => String(value ?? '').trim();

const normalizeMembers = (members) => {
  const result = [];
  (Array.isArray(members) ? members : []).forEach((member) => {
    const name = trimText(member);
    if (name && !result.includes(name)) result.push(name);
  });
  return result;
};

const sourceLabel = (ticket) => {
  if (ticket.ticketType === TICKET_TYPES.ATTACHMENT) {
    return ticket.attachmentKind === 'pdf' ? 'PDF 票券' : '圖片票券';
  }
  return ticket.ticketType === TICKET_TYPES.EXTERNAL_APP ? '外部 App 票券' : '網頁票券';
};

const dayNumber = (dayId) => {
  const match = /^Day\s+(\d+)$/i.exec(trimText(dayId));
  return match ? Number(match[1]) : null;
};

const formatUsageDate = (ticket, startDate) => {
  if (!trimText(ticket.dayId)) return '日期未指定';
  const date = deriveTicketUsageDate({ dayId: ticket.dayId, startDate });
  const number = dayNumber(ticket.dayId);
  if (!date || !number) return '日期未指定';
  return `第 ${number} 天・${date.replaceAll('-', '/')}${ticket.usageTime ? ` ${ticket.usageTime}` : ''}`;
};

const formatAudience = (ticket) => {
  if (ticket.audienceType === TICKET_AUDIENCE_TYPES.ALL) return '共同票券';
  const members = ticket.assignedMembers;
  if (members.length <= 2) return members.join('、');
  return `${members.slice(0, 2).join('、')}等 ${members.length} 人`;
};

const reminderText = (minutes) => {
  if (minutes === 60) return '建議提前 1 小時開啟';
  return minutes > 0 ? `建議提前 ${minutes} 分鐘開啟` : '';
};

const ActionAnchor = ({ href, children, secondary = false, isLight }) => (
  <a
    href={href}
    target="_blank"
    rel="noopener noreferrer"
    className={`inline-flex min-h-11 items-center justify-center gap-2 rounded-xl px-4 py-2 text-center text-sm font-bold ${secondary
      ? typeof isLight === 'boolean'
        ? isLight
          ? 'border border-blue-700/30 bg-blue-50/80 text-blue-800'
          : 'border border-blue-200/30 bg-blue-950/60 text-blue-100'
        : 'border border-blue-500/30 text-blue-600 dark:text-blue-300'
      : 'bg-(--travel-wash) text-(--travel-link)'}`}
  >
    <Icon name="link" size={17} />{children}
  </a>
);

function TicketCard({
  ticket,
  startDate,
  t,
  deleting,
  onEdit,
  onDelete,
  onOpenImage,
  onOpenAttachment,
  onCopyOrderNumber,
  opening,
  onCancelOpen,
}) {
  const [detailsOpen, setDetailsOpen] = useState(false);
  const detailsId = useId();
  const [copyState, setCopyState] = useState('idle');
  const copyPending = useRef(false);
  const copyOrder = async () => {
    if (copyPending.current) return;
    copyPending.current = true;
    setCopyState('pending');
    try {
      const copied = await onCopyOrderNumber(ticket.orderNumber);
      setCopyState(copied === false ? 'error' : 'idle');
    } catch {
      setCopyState('error');
    } finally {
      copyPending.current = false;
    }
  };
  const action = getTicketLaunchAction(ticket);
  const protectedAttachment = ticket.ticketType === TICKET_TYPES.ATTACHMENT
    && Boolean(ticket.storagePath)
    && typeof onOpenAttachment === 'function';
  const fallbackUrl = normalizeTicketHttpUrl(ticket.fallbackUrl);
  const showFallback = ticket.ticketType === TICKET_TYPES.EXTERNAL_APP
    && action.mode === 'app-link'
    && fallbackUrl
    && fallbackUrl !== action.url;
  const audience = formatAudience(ticket);
  const usageDate = formatUsageDate(ticket, startDate);
  const reminder = reminderText(ticket.reminderMinutes);
  const manual = action.mode === 'manual';
  const hasInstructions = Boolean(ticket.instructions);
  const showFullMembers = ticket.assignedMembers.length > 2;
  const showDetailToggle = manual || hasInstructions || showFullMembers;
  const toolTone = t?.isLight ? 'text-blue-700' : 'text-blue-200';
  const deleteTone = t?.isLight ? 'text-red-700' : 'text-red-200';
  const sourceTone = typeof t?.isLight === 'boolean'
    ? t.isLight
      ? 'bg-amber-100 text-amber-900'
      : 'bg-amber-950/70 text-amber-100'
    : 'bg-amber-500/15 text-amber-700 dark:text-amber-300';
  const warningTone = typeof t?.isLight === 'boolean'
    ? t.isLight
      ? 'bg-amber-100/80 text-amber-900'
      : 'bg-amber-950/70 text-amber-100'
    : 'bg-amber-500/10 text-amber-800 dark:text-amber-200';

  return (
    <article
      data-testid="ticket-card"
      data-ticket-id={ticket.id}
      className={`min-w-0 overflow-hidden rounded-(--travel-radius-card) border border-t-[5px] border-t-(--travel-link) p-4 [overflow-wrap:anywhere] ${t?.itemBg || 'bg-white dark:bg-slate-900'} ${t?.cardBorder || 'border-slate-200 dark:border-white/10'}`}
    >
      <div className="flex flex-wrap items-start justify-between gap-2">
        <div className="min-w-0 flex-[1_1_7.5rem]">
          <span className={`inline-flex items-center gap-1.5 rounded-lg px-2 py-1 text-xs font-bold ${sourceTone}`}>
            <Icon name="ticket" size={16} />{sourceLabel(ticket)}
          </span>
          <h3 className={`mt-1 text-lg font-bold leading-snug ${t?.mainText || 'text-slate-950 dark:text-white'}`}>
            {ticket.title || '未命名票券'}
          </h3>
        </div>
        <div data-testid="ticket-tools" className="flex shrink-0 gap-2">
          <button type="button" data-testid="ticket-edit-button" aria-label="編輯" onClick={(event) => { event.currentTarget.focus(); onEdit(ticket); }} className={`grid size-11 place-items-center rounded-xl hover:bg-(--travel-wash) ${toolTone}`}><Icon name="edit" size={18} /></button>
          <button type="button" data-testid="ticket-delete-button" aria-label={deleting ? '刪除中…' : '刪除'} onClick={() => onDelete(ticket.id)} disabled={deleting} className={`grid min-h-11 min-w-11 place-items-center rounded-xl text-xs hover:bg-red-500/10 disabled:opacity-50 ${deleteTone}`}>
            {deleting ? '刪除中…' : <Icon name="trash" size={18} />}
          </button>
        </div>
      </div>
      <dl className={`mt-2 min-w-0 space-y-1.5 text-sm leading-relaxed ${t?.subText || 'text-slate-600 dark:text-slate-300'}`}>
        <div><dt className="sr-only">使用日期</dt><dd className="font-medium tabular-nums">{usageDate}</dd></div>
        <div><dt className="sr-only">使用成員</dt><dd title={ticket.assignedMembers.join('、')}>{audience}</dd></div>
        {ticket.appName ? <div><dt className="sr-only">外部 App</dt><dd>外部 App：{ticket.appName}</dd></div> : null}
        {ticket.presenterMember ? <div><dt className="sr-only">主要出示人</dt><dd>由{ticket.presenterMember}負責出示</dd></div> : null}
        {reminder ? <div><dt className="sr-only">建議提前時間</dt><dd>{reminder}</dd></div> : null}
        {ticket.memo ? <div><dt className="sr-only">備註</dt><dd className="break-words">備註：{ticket.memo}</dd></div> : null}
      </dl>

      {ticket.ticketType === TICKET_TYPES.EXTERNAL_APP ? (
        <div className="mt-3 min-w-0 space-y-2 text-sm leading-relaxed">
          {ticket.orderNumber ? <p className="break-all">訂單編號：{ticket.orderNumber}</p> : null}
          {ticket.usageDetails ? <p className="break-words">座位／車次／班次：{ticket.usageDetails}</p> : null}
          {ticket.dynamicCode || ticket.requiresNetwork || ticket.requiresLogin ? (
            <div className={`space-y-1 rounded-xl p-3 ${warningTone}`}>
              {ticket.dynamicCode ? <p>⚠️ 動態條碼，請勿依賴截圖</p> : null}
              {ticket.requiresNetwork ? <p>使用時需要網路</p> : null}
              {ticket.requiresLogin ? <p>請提前確認已登入原 App</p> : null}
            </div>
          ) : null}
        </div>
      ) : null}

      <div className="mt-4 flex min-w-0 flex-wrap justify-end gap-2 border-t border-dashed border-(--travel-border) pt-3">
        {protectedAttachment ? (
          <button type="button" disabled={opening} aria-busy={opening} onClick={(event) => { event.currentTarget.focus(); onOpenAttachment(ticket); }} className="min-h-11 rounded-xl bg-(--travel-wash) px-4 py-2 text-sm font-bold text-(--travel-link) disabled:opacity-70">
            {opening ? '正在讀取票券…' : ticket.attachmentKind === 'pdf' ? '開啟 PDF 票券' : '全螢幕查看票券'}
          </button>
        ) : action.mode === 'fullscreen-image' ? (
          <button type="button" onClick={(event) => { event.currentTarget.focus(); onOpenImage(ticket); }} className="min-h-11 rounded-xl bg-(--travel-wash) px-4 py-2 text-sm font-bold text-(--travel-link)">全螢幕查看票券</button>
        ) : null}
        {!protectedAttachment && action.mode === 'pdf' ? <ActionAnchor href={action.url} isLight={t?.isLight}>開啟 PDF 票券</ActionAnchor> : null}
        {action.mode === 'web' ? <ActionAnchor href={action.url} isLight={t?.isLight}>開啟票券網站</ActionAnchor> : null}
        {action.mode === 'app-link' ? <ActionAnchor href={action.url} isLight={t?.isLight}>在 App 中開啟票券</ActionAnchor> : null}
        {manual ? (
          <button type="button" aria-expanded={detailsOpen} aria-controls={detailsId} onClick={() => setDetailsOpen((open) => !open)} className="min-h-11 rounded-xl bg-(--travel-wash) px-4 py-2 text-sm font-bold text-(--travel-link)">查看開啟方式</button>
        ) : null}
        {!protectedAttachment && action.mode === 'invalid' ? <button type="button" disabled className="min-h-11 rounded-xl bg-slate-300 px-4 py-2 text-xs font-black text-slate-600">{ticket.ticketType === TICKET_TYPES.ATTACHMENT ? '票券附件無法開啟' : '票券網址無法開啟'}</button> : null}
        {showFallback ? <ActionAnchor href={fallbackUrl} secondary isLight={t?.isLight}>開啟備用網頁</ActionAnchor> : null}
        {opening ? <button type="button" onClick={onCancelOpen} className="min-h-11 rounded-xl border px-4 py-2 text-sm font-black">取消開啟</button> : null}
        {ticket.orderNumber ? <button type="button" disabled={copyState === 'pending'} onClick={copyOrder} className="min-h-11 rounded-xl border border-slate-300 px-4 py-2 text-sm font-black">{copyState === 'pending' ? '複製中…' : '複製訂單編號'}</button> : null}
        {showDetailToggle && !manual ? <button type="button" aria-expanded={detailsOpen} aria-controls={detailsId} onClick={() => setDetailsOpen((open) => !open)} className="min-h-11 rounded-xl border border-slate-300 px-4 py-2 text-sm font-black">{hasInstructions ? '查看使用說明' : '查看完整成員'}</button> : null}
      </div>

      {copyState === 'error' ? (
        <label className="mt-3 block text-sm">
          <span role="status">無法自動複製，請選取下方編號手動複製。</span>
          <input aria-label="手動複製訂單編號" readOnly value={ticket.orderNumber} onFocus={(event) => event.currentTarget.select()} className={`mt-2 min-h-11 w-full min-w-0 rounded-xl border p-2 ${t?.inputBg || ''} ${t?.mainText || ''}`} />
        </label>
      ) : null}

      {detailsOpen ? (
        <div id={detailsId} className="mt-3 break-words rounded-2xl bg-slate-500/10 p-3 text-sm leading-relaxed">
          {showFullMembers ? <p>使用成員：{ticket.assignedMembers.join('、')}</p> : null}
          {manual ? <p className="font-black">請手動開啟 {ticket.appName || '原 App'}</p> : null}
          {ticket.instructions ? <p className="mt-2 whitespace-pre-wrap break-words">{ticket.instructions}</p> : manual ? (
            <ol className="mt-2 list-decimal space-y-1 pl-5">
              <li>開啟原 App</li>
              <li>登入原訂購帳號</li>
              <li>進入訂單或票券頁面</li>
              <li>找到這張票券</li>
            </ol>
          ) : null}
        </div>
      ) : null}
    </article>
  );
}

export function TicketWalletSection({
  offline,
  tickets = [],
  members = [],
  activeMember = '',
  startDate = '',
  t = {},
  isActive = true,
  isSavingTicket = false,
  deletingTicketId = '',
  onCreateTicket,
  onEditTicket,
  onDeleteTicket,
  onOpenImage,
  onOpenAttachment,
  onCopyOrderNumber,
  openingTicketId = '',
  onCancelOpen,
}) {
  const validMembers = useMemo(() => normalizeMembers(members), [members]);
  const normalizedActiveMember = validMembers.includes(trimText(activeMember)) ? trimText(activeMember) : '';
  const normalizedTickets = useMemo(() => (
    (Array.isArray(tickets) ? tickets : []).map((ticket) => normalizeTicket(ticket, { members: validMembers }))
  ), [tickets, validMembers]);
  const [view, setView] = useState({ type: 'identity' });
  const effectiveView = view.type === 'identity'
    ? normalizedActiveMember
      ? { type: 'member', member: normalizedActiveMember }
      : { type: 'all' }
    : view.type === 'member' && !validMembers.includes(view.member)
      ? { type: 'all' }
      : view;
  const filteredTickets = filterTicketsForView(normalizedTickets, effectiveView);
  const filterClass = 'min-h-11 min-w-11 grow shrink-0 rounded-xl px-3 py-2 text-sm font-medium text-(--travel-muted-ink) aria-pressed:bg-(--travel-surface) aria-pressed:font-bold aria-pressed:text-(--travel-link) aria-pressed:shadow-sm';

  const emptyTitle = normalizedTickets.length === 0
    ? '尚未加入票券'
    : effectiveView.type === 'common'
      ? '尚未加入共同票券'
      : effectiveView.type === 'member'
        ? '目前沒有指定給這位成員的個人票券'
        : '這個分類目前沒有票券';

  return (
    <section
      data-testid="ticket-panel"
      hidden={!isActive}
      className={`min-w-0 flex-1 flex-col overflow-x-hidden overflow-y-auto overscroll-y-contain backdrop-blur-xl [&_button:focus-visible]:outline-2 [&_button:focus-visible]:outline-offset-2 [&_button:focus-visible]:outline-blue-500 [&_a:focus-visible]:outline-2 [&_a:focus-visible]:outline-offset-2 [&_a:focus-visible]:outline-blue-500 ${isActive ? 'flex' : 'hidden'} ${t?.sidebarBg || ''}`}
    >
      <header className={`shrink-0 border-b p-4 sm:p-6 ${t?.headerBg || ''} ${t?.cardBorder || ''}`}>
        <div className="flex min-w-0 items-center justify-between gap-3">
          <div className="min-w-0">
            <h2 className={`break-words text-2xl font-bold ${t?.mainText || ''}`}>票券夾</h2>
          </div>
          <Button variant="primary" data-testid="add-ticket-button" onClick={(event) => { event.currentTarget.focus(); onCreateTicket(); }} disabled={isSavingTicket} leadingIcon={<Icon name="plus" size={17} />}>新增票券</Button>
        </div>

        <div role="group" className="mt-3 flex max-w-full gap-1 overflow-x-auto overscroll-x-contain rounded-2xl bg-(--travel-canvas) p-1" aria-label="票券篩選">
          <button type="button" data-testid="ticket-filter-all" aria-pressed={effectiveView.type === 'all'} onClick={() => setView({ type: 'all' })} className={filterClass}>全部</button>
          <button type="button" data-testid="ticket-filter-common" aria-pressed={effectiveView.type === 'common'} onClick={() => setView({ type: 'common' })} className={filterClass}>共同</button>
          {normalizedActiveMember ? <button type="button" data-testid="ticket-filter-mine" aria-pressed={view.type === 'identity'} onClick={() => setView({ type: 'identity' })} className={filterClass}>我的・{normalizedActiveMember}</button> : null}
          {validMembers.map((member) => (
            <button key={member} type="button" data-testid="ticket-filter-member" data-member={member} aria-pressed={view.type === 'member' && effectiveView.member === member} onClick={() => setView({ type: 'member', member })} className={filterClass}>
              {member}
            </button>
          ))}
        </div>
        {offline?.accountUid && offline.roomId && <OfflinePackButton offline={offline} tickets={filterTicketsForView(
          normalizedTickets, normalizedActiveMember ? { type: 'member', member: normalizedActiveMember } : { type: 'common' },
        )} />}
      </header>

      <div className="min-w-0 p-4 pb-24">
        {filteredTickets.length === 0 ? (
          <div className="mx-auto mt-12 flex max-w-md flex-col items-center text-center">
            <Icon name="ticket" size={36} className="text-(--travel-link)" />
            <h3 className={`mt-4 font-black ${t?.mainText || ''}`}>{emptyTitle}</h3>
            {normalizedTickets.length === 0 ? (
              <p className={`mt-2 text-sm ${t?.subText || ''}`}>
                可加入圖片、PDF、網頁票券，或只保存外部 App 的開啟方式。
              </p>
            ) : null}
            {normalizedTickets.length > 0 ? <button type="button" onClick={() => setView({ type: 'all' })} className={`mt-4 min-h-11 rounded-xl border px-3 py-2 text-sm font-black ${t?.cardBorder || ''} ${t?.mainText || ''}`}>查看全部票券</button> : null}
          </div>
        ) : (
          <div className="grid min-w-0 grid-cols-[repeat(auto-fit,minmax(min(100%,20rem),1fr))] items-start gap-4">
            {filteredTickets.map((ticket, index) => (
              <TicketCard
                key={ticket.id || `ticket-${index}`}
                ticket={ticket}
                startDate={startDate}
                t={t}
                deleting={deletingTicketId === ticket.id}
                onEdit={onEditTicket}
                onDelete={onDeleteTicket}
                onOpenImage={onOpenImage}
                onOpenAttachment={onOpenAttachment}
                onCopyOrderNumber={onCopyOrderNumber}
                opening={Boolean(openingTicketId) && openingTicketId === ticket.id}
                onCancelOpen={onCancelOpen}
              />
            ))}
          </div>
        )}
      </div>
    </section>
  );
}
