import { useLayoutEffect } from 'react';

// Dialogs are rendered through portals, outside the current page's DOM subtree.
export function useTravelThemeTone(isLight) {
  useLayoutEffect(() => {
    if (isLight == null) return;
    const root = document.documentElement;
    root.dataset.tone = isLight ? 'light' : 'dark';
    return () => { delete root.dataset.tone; };
  }, [isLight]);
}
