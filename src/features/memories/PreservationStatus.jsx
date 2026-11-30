import React from 'react';
import { Icon } from '../../components/ui/Icon.jsx';

export function PreservationStatus({ summary, error = '' }) {
  if (summary === undefined && !error) return null;
  let label = '尚未永久保存';
  if (error) label = error;
  else if (summary?.state === 'complete') label = '已永久保存';
  else if (summary?.state === 'partial') label = `照片尚未全部保存（${summary.saved || 0}/${summary.total || 0}）`;
  else if (['queued', 'copying'].includes(summary?.state)) label = `照片保存中（${summary.saved || 0}/${summary.total || 0}）`;
  else if (summary?.state === 'deleting') label = '正在刪除個人回憶…';
  else if (summary?.state === 'deleted') label = '個人回憶已刪除';
  const state = error ? 'error' : summary?.state;
  const icon = state === 'complete' ? 'checkCircle' : ['queued', 'copying'].includes(state) ? 'clock' : 'info';
  return <p className="journal-preservation" role="status" data-state={state}><Icon name={icon} size={16} />{label}</p>;
}
