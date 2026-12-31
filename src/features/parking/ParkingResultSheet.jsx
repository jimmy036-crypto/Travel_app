import React from 'react';
import { estimateParkingCost } from './parkingEstimate.js';
import { getMaximumLabel } from './parkingTariffModel.js';

const matchConfidenceLabels = new Map([
  ['high', '可信度高'],
  ['medium', '可信度中'],
  ['low', '可信度低'],
]);

const openSafely = (url) => {
  if (/^https:\/\/(?:www\.)?google\.com\/maps\//i.test(String(url || '')) || /^https:\/\/tdx\.transportdata\.tw\//i.test(String(url || ''))) {
    window.open(url, '_blank', 'noopener,noreferrer');
  }
};

export function ParkingResultSheet({ facilities, selectedId, onSelect, onSave, canEdit, anchor, sort, onSortChange, t }) {
  if (!facilities.length) return null;
  const positiveText = t.isLight === false ? 'text-emerald-200' : 'text-emerald-800';
  const accentText = t.isLight === false ? 'text-blue-200' : 'text-blue-800';
  const warningText = t.isLight === false ? 'text-amber-200' : 'text-amber-800';
  const selectedTone = t.isLight === false
    ? 'border-blue-300 ring-2 ring-blue-300/30'
    : 'border-blue-600 ring-2 ring-blue-600/20';
  return (
    <section data-testid="parking-result-sheet" className={`absolute inset-x-2 bottom-2 z-30 max-h-[48%] overflow-y-auto overscroll-contain rounded-(--travel-radius-card) border p-3 shadow-lg [overflow-wrap:anywhere] lg:bottom-4 lg:left-auto lg:right-4 lg:w-96 ${t.headerBg} ${t.cardBorder}`}>
      <div className="mb-2 flex flex-wrap items-center justify-between gap-2">
        <strong className={`text-sm ${t.mainText}`}>為 {anchor?.customName || anchor?.name || '此景點'} 找停車</strong>
        <select aria-label="停車排序" value={sort} onChange={(event) => onSortChange(event.target.value)} className={`min-h-11 rounded-xl border bg-transparent px-2 text-base md:text-sm ${t.cardBorder} ${t.mainText}`}>
          <option value="best">最適合</option><option value="distance">距離最近</option><option value="availability">仍有車位</option><option value="tariff">費率完整</option>
        </select>
      </div>
      <p className={`mb-3 text-xs leading-relaxed ${t.subText}`} translate="no">Google Maps 與 TDX 資料分開標示；價格以現場公告為準。</p>
      <div className="grid gap-2">
        {facilities.map((facility) => {
          const selected = facility.id === selectedId;
          const estimate = estimateParkingCost({ tariff: facility.tariff, stayTime: anchor?.stayTime, arrivalTime: anchor?.time });
          return (
            <article key={facility.id} data-testid="parking-result" className={`rounded-2xl border bg-(--travel-surface) p-3 text-xs leading-relaxed tabular-nums ${selected ? selectedTone : t.cardBorder}`}>
              <button type="button" aria-pressed={selected} onClick={() => onSelect(facility.id)} className="min-h-11 w-full text-left">
                <strong className={`block text-base leading-snug ${t.mainText}`}>{facility.name}</strong>
                <span className={`mt-1 block font-semibold ${accentText}`}>
                  {facility.distanceToDestinationMeters ?? '—'}m · 步行 {facility.walkingMinutes ?? '—'} 分
                </span>
                <span className={`block ${t.subText}`}>
                  {facility.opening.text} · {facility.availability.availableSpaces === null ? '車位未知' : `剩餘 ${facility.availability.availableSpaces}/${facility.availability.totalSpaces ?? '—'}`}
                </span>
                <span className={`mt-2 block rounded-xl bg-(--travel-canvas) px-3 py-2 ${estimate.amount === null ? t.subText : accentText}`}>
                  <span className="block text-sm font-bold">{estimate.message}</span>
                  {facility.tariff.hourlyEquivalent !== null ? <span className={`mr-2 ${positiveText}`}>約 NT${facility.tariff.hourlyEquivalent}／小時</span> : null}
                  {getMaximumLabel(facility.tariff) ? <span className={positiveText}>{getMaximumLabel(facility.tariff)}</span> : null}
                </span>
              </button>
              {facility.matchConfidence === 'medium' ? <p className={`mt-1 font-bold ${warningText}`}>官方資料為可能配對，請確認名稱與位置。</p> : null}
              {facility.restrictions.maxHeightMeters !== null ? <p className={t.subText}>限高 {facility.restrictions.maxHeightMeters}m</p> : null}
              <details className={t.subText}>
                <summary className="min-h-11 cursor-pointer py-3 font-semibold">費率與資料來源 · {facility.source.label}</summary>
                <p className={t.mainText}>官方原始費率：{facility.tariff.rawText || '費率資料未提供'}</p>
                <p className="mt-1">來源：{facility.source.label} · 資料配對：{matchConfidenceLabels.get(facility.matchConfidence) || '尚未確認'} · 更新：{facility.source.providerUpdatedAt || facility.source.fetchedAt || '未知'}</p>
                {facility.restrictions.reservation === true ? <p>支援預約（本 App 不提供預約操作）</p> : null}
              </details>
              <div className="flex flex-wrap gap-2">
                <button type="button" onClick={() => openSafely(facility.navigationUrl)} className="min-h-11 w-full rounded-xl bg-blue-700 px-3 text-sm font-bold text-white transition-colors hover:bg-blue-800">導航到停車場</button>
                <button type="button" disabled={!canEdit} onClick={() => onSave(facility)} className={`min-h-11 min-w-36 flex-1 rounded-xl border px-2 text-sm font-bold transition-colors disabled:cursor-not-allowed disabled:opacity-50 ${t.cardBorder} ${t.mainText}`}>設為此景點停車場</button>
                {facility.source.url ? <button type="button" onClick={() => openSafely(facility.source.url)} className={`min-h-11 rounded-xl border px-3 text-sm font-bold ${t.cardBorder} ${t.mainText}`}>來源</button> : null}
              </div>
            </article>
          );
        })}
      </div>
    </section>
  );
}
