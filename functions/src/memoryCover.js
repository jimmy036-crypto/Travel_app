import { Buffer } from 'node:buffer';
import { randomUUID } from 'node:crypto';
import { CollaborationError, requireGoogleIdentity, validateRoomId } from './domain.js';
import { COVER_ART_IDS } from './coverArtIds.js';

// The dot prevents collisions with archive operation IDs. Original photos are never written here.
export const COVER_NAMESPACE = 'cover.v1';
const maxBytes = 512 * 1024;
const fail = (code, message) => { throw new CollaborationError(code, message); };
const invalid = () => fail('invalid-argument', '封面格式不正確，請重新選擇。');
const storagePath = (uid, roomId, id) => `travelMemories/${uid}/${roomId}/${COVER_NAMESPACE}/${id}`;

function decodeJpeg(value) {
  if (typeof value !== 'string' || value.length > 4 * Math.ceil(maxBytes / 3)) invalid();
  const bytes = Buffer.from(value, 'base64');
  if (bytes.length < 24 || bytes.length > maxBytes || bytes.toString('base64') !== value
    || bytes.readUInt16BE(0) !== 0xffd8 || bytes.readUInt16BE(bytes.length - 2) !== 0xffd9) invalid();

  // Only accept bounded canvas JPEGs with a frame and scan. Do not retain camera EXIF.
  let frame = false;
  for (let pos = 2; pos + 4 < bytes.length - 2;) {
    const marker = bytes.readUInt16BE(pos);
    const length = bytes.readUInt16BE(pos + 2);
    if (marker < 0xff00 || marker === 0xffe1 || length < 2 || pos + length + 2 >= bytes.length - 2) invalid();
    if (marker === 0xffc0 || marker === 0xffc2) {
      if (length < 11 || frame) invalid();
      const h = bytes.readUInt16BE(pos + 5);
      const w = bytes.readUInt16BE(pos + 7);
      if (!h || !w || h > 4096 || w > 4096) invalid();
      frame = true;
    }
    if (marker === 0xffda && frame && length >= 8) return bytes;
    pos += 2 + length;
  }
  invalid();
}

function checkAccount(account, roomId, revision) {
  if (!account?.memories?.[roomId] || account.deletedMemories?.[roomId]) fail('failed-precondition', '這份回憶已不存在。');
  const current = account.covers?.[roomId];
  if ((current?.revision ?? 0) !== revision) fail('aborted', '封面已在其他畫面更新，請重新開啟後再試。');
  return current;
}

export function createCoverService({ database, bucket, read, transact, safeDelete, clock }) {
  const saveMemoryCover = async (data, auth) => {
    const { uid } = requireGoogleIdentity(auth);
    const roomId = validateRoomId(data?.roomId);
    const { revision, kind, x = 50, y = 50, zoom = 1 } = data;
    if (!Number.isSafeInteger(revision) || revision < 0 || revision >= Number.MAX_SAFE_INTEGER
      || !['auto', 'art', 'archive', 'upload'].includes(kind)
      || ![x, y, zoom].every(Number.isFinite) || x < 0 || x > 100 || y < 0 || y > 100 || zoom < 1 || zoom > 3) invalid();
    const accountPath = `personalTravel/${uid}`;
    const cover = { revision: revision + 1, kind };
    if (kind !== 'auto') Object.assign(cover, { x, y, zoom });
    if (kind === 'art') {
      if (!COVER_ART_IDS.includes(data.artId)) invalid();
      cover.artId = data.artId;
    }
    if (kind === 'archive') {
      const { photoId } = data;
      if (typeof photoId !== 'string' || !/^[A-Za-z0-9_-]{1,128}$/.test(photoId)) invalid();
      const archive = await read(`travelMemoryArchives/${uid}/${roomId}`);
      const photo = archive?.photos?.[photoId];
      if (!photo || !/^[A-Za-z0-9_-]{1,128}$/.test(archive.operation?.id || '')
        || ['deleting', 'deleted'].includes(archive.summary?.state)
        || archive.operation.sources?.[photoId]?.status !== 'saved'
        || photo.storagePath !== `travelMemories/${uid}/${roomId}/${archive.operation.id}/${photoId}`
        || !['image/jpeg', 'image/png', 'image/gif', 'image/webp'].includes(photo.contentType)) {
        fail('failed-precondition', '找不到已保存的旅程照片。');
      }
      Object.assign(cover, { photoId, photo });
    }

    let upload;
    if (kind === 'upload') {
      const previous = checkAccount(await read(accountPath), roomId, revision);
      if (data.jpeg === undefined) {
        if (previous?.kind !== 'upload' || !previous.photoId
          || previous.photo?.storagePath !== storagePath(uid, roomId, previous.photoId)) invalid();
        Object.assign(cover, { photoId: previous.photoId, photo: previous.photo });
      } else {
        upload = decodeJpeg(data.jpeg);
        const photoId = `${cover.revision}-${randomUUID()}`;
        cover.photoId = photoId;
        cover.photo = { name: '自訂封面', storagePath: storagePath(uid, roomId, photoId), size: upload.length, contentType: 'image/jpeg' };
      }
    }
    try {
      if (upload) {
        const file = bucket.file(cover.photo.storagePath);
        const cacheControl = 'private, no-store, max-age=0';
        await file.save(upload, {
          resumable: false, preconditionOpts: { ifGenerationMatch: 0 },
          metadata: { contentType: 'image/jpeg', cacheControl,
            metadata: { uid, operationId: COVER_NAMESPACE, photoId: cover.photoId } },
        });
        const [meta] = await file.getMetadata();
        if (meta.contentType !== 'image/jpeg' || Number(meta.size) !== upload.length || meta.cacheControl !== cacheControl
          || meta.metadata?.uid !== uid || meta.metadata?.operationId !== COVER_NAMESPACE
          || meta.metadata?.photoId !== cover.photoId || Object.keys(meta.metadata).length !== 3) {
          fail('failed-precondition', '無法確認封面已安全儲存。');
        }
      }
      const result = await transact(database.ref(accountPath), (account) => {
        checkAccount(account, roomId, revision);
        return { ...account, covers: { ...account.covers, [roomId]: cover } };
      });
      if (!result.committed) fail('aborted', '封面儲存失敗，請再試一次。');
      return { cover };
    } catch (error) {
      // An interrupted transaction may have committed. Never remove the live file.
      if (upload && Number(error.code) !== 412 && (await read(`${accountPath}/covers/${roomId}/photoId`)) !== cover.photoId) {
        await cleanupReplacedMemoryCover(uid, roomId, cover);
      }
      throw error;
    }
  };

  // Called by a retryable DB trigger. A new upload always uses a new ID, even after reset.
  const cleanupReplacedMemoryCover = async (uid, roomId, before, after) => {
    if (before?.kind !== 'upload' || after?.photoId === before.photoId
      || !/^\d+-[a-f0-9-]{36}$/.test(before.photoId)) return;
    const path = storagePath(uid, roomId, before.photoId);
    if (before.photo?.storagePath !== path) return;
    try {
      const [meta] = await bucket.file(path).getMetadata();
      await safeDelete(path, meta.generation);
    } catch (error) { if (Number(error.code) !== 404) throw error; }
  };

  const cleanupFinalizedCover = async (object, uid, roomId, photoId) => {
    const account = await read(`personalTravel/${uid}`);
    const current = account?.covers?.[roomId];
    if (current?.kind === 'upload' && current.photo.storagePath === object.name) return { ignored: true };
    // A finalize event can precede the transaction. Retry until its revision is decided,
    // or until the callable's deadline has passed, also covering crashes after upload.
    if (account?.memories?.[roomId] && !account.deletedMemories?.[roomId]
      && (current?.revision ?? 0) < Number(photoId.split('-')[0])
      && clock() - Date.parse(object.timeCreated) < 120000) return { retryRequired: true };
    await safeDelete(object.name, String(object.generation));
    return { completed: true };
  };
  return { saveMemoryCover, cleanupReplacedMemoryCover, cleanupFinalizedCover };
}
