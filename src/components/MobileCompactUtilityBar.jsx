import React from 'react';

import { Icon } from './ui/Icon.jsx';

export function MobileCompactUtilityBar({ onBack, settingsNode, syncStatusNode, t }) {
  return (
    <header
      data-testid="mobile-compact-utility-bar"
      className={`relative z-50 @container flex shrink-0 items-center justify-between gap-[6px] border-b px-[14px] pb-[5px] pt-[max(4px,env(safe-area-inset-top))] ${t.headerBg} ${t.cardBorder}`}
    >
      <button
        type="button"
        data-testid="back-to-lobby"
        onClick={onBack}
        aria-label="返回旅程大廳"
        className="flex min-h-[44px] min-w-[44px] shrink-0 items-center gap-[6px] rounded-xl text-sm font-bold text-(--travel-link)"
      >
        <Icon name="arrowLeft" />
        <span className="hidden @min-[17rem]:inline">全部旅程</span>
      </button>
      <div className="flex min-w-0 items-center gap-[6px]">
        {syncStatusNode}
        {settingsNode}
      </div>
    </header>
  );
}
