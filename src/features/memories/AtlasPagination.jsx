import React from 'react';
import { Icon } from '../../components/ui/Icon.jsx';

export function AtlasPagination({ page, count, onPage }) {
  if (count < 2) return null;
  return <nav className="atlas-pagination" aria-label="結果分頁">
    <button type="button" disabled={page === 1} onClick={() => onPage(page - 1)}><Icon name="chevronLeft" size={16} />上一頁</button>
    <span aria-live="polite">第 {page} / {count} 頁</span>
    <button type="button" disabled={page === count} onClick={() => onPage(page + 1)}>下一頁<Icon name="chevronRight" size={16} /></button>
  </nav>;
}
