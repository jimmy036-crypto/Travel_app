import React from 'react';

import { getTransitTimelinePresentation } from '../../helpers.js';

export function TransitTimelineRow({ item, duration, index, t, onEdit }) {
  const presentation = getTransitTimelinePresentation(item, duration);
  const content = (
    <>
      <span aria-hidden="true">{presentation.icon}</span>
      <span>{presentation.label}</span>
      <span aria-hidden="true">・</span>
      <span>{presentation.detail}</span>
    </>
  );

  return (
    <div
      data-testid="transit-timeline-row"
      data-index={String(index)}
      data-state={presentation.state}
      className="grid grid-cols-[44px_minmax(0,1fr)] gap-[8px]"
    >
      <div className="relative flex min-h-[44px] justify-center" aria-hidden="true">
        <span className="absolute inset-y-0 w-px border-l border-dashed border-slate-400/60" />
      </div>
      {onEdit ? (
        <button
          type="button"
          onClick={(event) => {
            event.stopPropagation();
            onEdit();
          }}
          className={`flex min-h-[44px] min-w-0 flex-wrap items-center gap-x-1 gap-y-0.5 self-center rounded-xl px-2 text-left text-sm font-bold leading-5 ${t.subText}`}
          aria-label={`編輯交通方式：${presentation.label}，${presentation.detail}`}
        >
          {content}
        </button>
      ) : (
        <div className={`flex min-h-[44px] min-w-0 flex-wrap items-center gap-x-1 gap-y-0.5 px-2 text-sm font-bold leading-5 ${t.subText}`}>
          {content}
        </div>
      )}
    </div>
  );
}
