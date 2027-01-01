// Explicit local copies live separately from the automatically saved, text-only snapshot.
const STORE = 'packs';
const MAX_BYTES = 10 * 1024 * 1024;
const imageTypes = new Set(['image/jpeg', 'image/png', 'image/webp', 'image/gif']);
const validType = (kind, type) => kind === 'image' ? imageTypes.has(type) : kind === 'pdf' && type === 'application/pdf';

export function canSaveOffline(ticket, roomId) {
  if (ticket.ticketType !== 'attachment' || !['image', 'pdf'].includes(ticket.attachmentKind)
    || ticket.dynamicCode || ticket.requiresLogin || ticket.requiresNetwork) return false;
  const path = ticket.storagePath || '';
  return Boolean(ticket.id && roomId && path.startsWith(`rooms/${roomId}/tickets/${ticket.id}/`)
    && /^rooms\/[^/]+\/tickets\/[^/]+\/[^/]{1,240}$/.test(path));
}

export async function loadTicketFile(ticket, roomId, repository) {
  if (!canSaveOffline(ticket, roomId)) throw new Error('無法離線保存這張票券。');
  // The authenticated repository returns an object URL. Never fetch a supplied web URL.
  const url = await repository.readAttachment({ storagePath: ticket.storagePath });
  if (!url?.startsWith('blob:')) throw new Error('無法讀取票券。');
  const response = await fetch(url);
  if (!response.ok) throw new Error('無法讀取票券。');
  const blob = await response.blob();
  if (!validType(ticket.attachmentKind, blob.type) || !blob.size || blob.size > MAX_BYTES) {
    throw new Error('票券格式或容量不符。');
  }
  return {
    id: ticket.id, title: ticket.title, dayId: ticket.dayId, updatedAt: ticket.updatedAt,
    kind: ticket.attachmentKind, type: blob.type, bytes: await blob.arrayBuffer(),
  };
}

// Offline WebKit can route both FileReader and blob: image requests through its
// network layer. Encode the stored bytes directly. Each non-final chunk must end
// on a three-byte boundary so base64 padding occurs only at the end of the file.
function dataSource(file) {
  const bytes = new Uint8Array(file.bytes);
  const chunkSize = 3 * 8192;
  const chunks = [];
  for (let offset = 0; offset < bytes.length; offset += chunkSize) {
    const chunk = bytes.subarray(offset, offset + chunkSize);
    chunks.push(btoa(String.fromCharCode(...chunk)));
  }
  return `data:${file.type};base64,${chunks.join('')}`;
}

export function openPackFile(file) {
  if (!(file?.bytes instanceof ArrayBuffer) || !file.bytes.byteLength
    || file.bytes.byteLength > MAX_BYTES || !validType(file.kind, file.type)) return null;
  const source = dataSource(file);
  return {
    id: file.id, title: file.title, dayId: file.dayId, kind: file.kind, offline: true,
    ...(file.kind === 'pdf'
      ? { url: URL.createObjectURL(new Blob([file.bytes], { type: file.type })), downloadUrl: source }
      : { url: source }),
  };
}

// A single record per account and trip. Replacements are atomic even on quota failure.
function runTransaction(mode, operation) {
  return new Promise((resolve, reject) => {
    const request = indexedDB.open('travel-offline-packs', 1);
    request.onupgradeneeded = () => request.result.createObjectStore(STORE);
    request.onerror = () => reject(request.error);
    request.onsuccess = () => {
      const db = request.result;
      try {
        const transaction = db.transaction(STORE, mode);
        const result = operation(transaction.objectStore(STORE));
        transaction.oncomplete = () => resolve(result?.result ?? null);
        transaction.onabort = () => reject(transaction.error);
      } catch (error) { reject(error); }
      finally { db.close(); }
    };
  });
}

export function readPack(uid, roomId) {
  if (!uid || !roomId) return Promise.resolve(null);
  return runTransaction('readonly', (store) => store.get([uid, roomId]));
}

export function savePack(uid, roomId, pack) {
  if (!uid || !roomId) throw new Error('請重新登入。');
  return runTransaction('readwrite', (store) => store.put(pack, [uid, roomId]));
}

export function clearPack(uid, roomId) {
  if (!uid || !roomId) return Promise.resolve();
  return runTransaction('readwrite', (store) => store.delete([uid, roomId]));
}

export function clearAccountPacks(uid) {
  if (!uid) return Promise.resolve();
  return runTransaction('readwrite', (store) => store.delete(IDBKeyRange.bound([uid], [uid, []])));
}

// Drop removed/replaced files when a newer online version arrives. Never copy new files silently.
export function syncPackFiles(uid, roomId, tickets) {
  return runTransaction('readwrite', (store) => {
    const key = [uid, roomId];
    const request = store.get(key);
    request.onsuccess = () => {
      const current = request.result;
      if (!current) return;
      const kept = current.files.filter((file) => tickets.some((item) =>
        item.id === file.id && item.updatedAt === file.updatedAt && item.attachmentKind === file.kind));
      if (kept.length !== current.files.length) {
        current.files = kept;
        store.put(current, key);
      }
    };
    return request;
  });
}
