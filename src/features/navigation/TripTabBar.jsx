import React from 'react';

import { Icon } from '../../components/ui/Icon.jsx';

const MOBILE_TABS = [
  { id: 'plan', label: '行程', icon: 'calendar', testId: 'mobile-nav-plan' },
  { id: 'map', label: '地圖', icon: 'map', testId: 'mobile-nav-map' },
  { id: 'ticket', label: '票券', icon: 'ticket', testId: 'ticket-tab-button' },
  { id: 'expense', label: '記帳', icon: 'receipt', testId: 'expense-tab-button' },
];

const DESKTOP_TABS = [
  { id: 'plan', label: '行程', icon: 'calendar' },
  { id: 'expense', label: '記帳', icon: 'receipt', testId: 'expense-tab-button' },
  { id: 'ticket', label: '票券', icon: 'ticket', testId: 'ticket-tab-button' },
];

export function TripTabBar({ activeTab, layout, onSelect, t }) {
  const inactiveHoverClass = t?.isLight === false
    ? 'hover:bg-white/10'
    : 'hover:bg-slate-900/5';

  if (layout === 'mobile') {
    return (
      <nav
        data-testid="mobile-bottom-navigation"
        aria-label="旅程主要功能"
        style={{ paddingBottom: 'max(env(safe-area-inset-bottom), 0.5rem)' }}
        className="travel-dock z-30 grid shrink-0 grid-cols-4 px-[7px] pt-[5px] md:hidden"
      >
        {MOBILE_TABS.map((tab) => {
          const isActive = activeTab === tab.id;
          return (
            <button
              key={tab.id}
              type="button"
              data-testid={tab.testId}
              data-layout={tab.id === 'ticket' || tab.id === 'expense' ? 'mobile' : undefined}
              aria-current={isActive ? 'page' : undefined}
              onClick={() => onSelect(tab.id)}
              className={isActive ? undefined : `${t.subText} ${inactiveHoverClass}`}
            >
              <Icon name={tab.icon} size={20} strokeWidth={isActive ? 2.2 : 1.8} />
              <span>{tab.label}</span>
            </button>
          );
        })}
      </nav>
    );
  }

  return (
    <nav
      aria-label="旅程主要功能"
      className="hidden min-h-11 items-center gap-1 rounded-2xl bg-(--travel-canvas) p-1 md:flex"
    >
      {DESKTOP_TABS.map((tab) => {
        const isActive = tab.id === 'plan'
          ? activeTab === 'plan' || activeTab === 'map'
          : activeTab === tab.id;
        return (
          <button
            key={tab.id}
            type="button"
            data-testid={tab.testId}
            data-layout={tab.testId ? 'desktop' : undefined}
            aria-current={isActive ? 'page' : undefined}
            onClick={() => onSelect(tab.id)}
            className={`flex min-h-11 items-center gap-2 rounded-xl px-3 text-sm font-bold transition-colors duration-200 ${
              isActive
                ? 'bg-(--travel-wash) text-(--travel-link)'
                : `${t.subText} ${inactiveHoverClass}`
            }`}
          >
            <Icon name={tab.icon} size={17} />
            <span>{tab.label}</span>
          </button>
        );
      })}
    </nav>
  );
}

export default TripTabBar;
