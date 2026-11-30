export const COLLECTION_LIMIT = 200;
export const PAGE_SIZE = 20;

export function sourceKey(item) {
  const room = item.sourceRoomId || item.roomId;
  const visit = item.sourceVisitId || item.visitId;
  return room && visit ? JSON.stringify([room, visit]) : '';
}

export function isVisited(item, memories) {
  return memories[item.roomId]?.visits?.[item.visitId]?.status === 'visited';
}

export function editableItems(items, memories) {
  return Object.fromEntries(Object.entries(items || {}).map(([id, item]) => [id,
    isVisited(item, memories) ? item : { ...item, roomId: '', visitId: '' },
  ]));
}

export function activeCollections(collections) {
  return Object.entries(collections || {}).filter(([, entry]) => !entry.deleted).map(([id, entry]) => ({ ...entry, id }));
}

export function revisitKey(item) {
  return sourceKey(item) || JSON.stringify(['place', item.name.trim(), (item.city || '').trim()]);
}

export function newWishlistItem(item) {
  const room = item.sourceRoomId || item.roomId;
  const visit = item.sourceVisitId || item.visitId;
  return { name: item.name, city: item.city || '', roomId: '', visitId: '', ...(room && visit ? { sourceRoomId: room, sourceVisitId: visit } : {}) };
}
