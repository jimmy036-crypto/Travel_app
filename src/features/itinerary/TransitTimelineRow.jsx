import React from 'react';

import { Icon } from '../../components/ui/Icon.jsx';
import { getTransitTimelinePresentation } from '../../helpers.js';

const MODE_ICONS = { AUTO: 'car', DRIVE: 'car', WALK: 'walk', TRAIN: 'train', TRANSIT: 'train', FLIGHT: 'plane' };

export function TransitLeg({ item, presentation }) {
  const mode = String(item?.nextLeg?.mode || 'AUTO').toUpperCase();
  const hasError = presentation.state === 'error';
  return (
    <>
      <Icon name={hasError ? 'info' : MODE_ICONS[mode] || 'car'} size={17} />
      <span className="min-w-0 [overflow-wrap:anywhere]">
        {presentation.label}・<strong className={hasError ? 'text-(--travel-rust)' : 'text-(--travel-link)'}>{presentation.detail}</strong>
      </span>
    </>
  );
}

export function TransitTimelineRow({ item, duration, index, t, onEdit }) {
  const presentation = getTransitTimelinePresentation(item, duration);
  const Tag = onEdit ? 'button' : 'div';

  return (
    <div
      data-testid="transit-timeline-row"
      data-index={String(index)}
      data-state={presentation.state}
      className="grid grid-cols-[var(--time-column)_minmax(0,1fr)] gap-[8px]"
    >
      <div className="mr-[11px] border-r border-dashed border-(--travel-muted-ink)/60" aria-hidden="true" />
      <Tag
        type={onEdit ? 'button' : undefined}
        onClick={onEdit && ((event) => {
          event.stopPropagation();
          onEdit();
        })}
        aria-label={onEdit ? `編輯交通方式：${presentation.label}，${presentation.detail}` : undefined}
        className={`flex min-h-[44px] min-w-0 items-center gap-[6px] rounded-xl text-left text-sm font-medium leading-5 ${t.subText}`}
      >
        <TransitLeg item={item} presentation={presentation} />
        {onEdit ? <Icon name="edit" size={14} className="shrink-0" /> : null}
      </Tag>
    </div>
  );
}
