import { isPrivateMemoryPhoto } from './journalModel.js';

export const centerCrop = { x: 50, y: 50, zoom: 1 };

export function coverPhoto(cover, summary, uid, roomId) {
  const photo = !cover || cover.kind === 'auto' ? summary?.coverPhoto : cover.photo;
  return isPrivateMemoryPhoto(photo, uid, roomId) ? photo : null;
}

// The position anchors both the object-fit overflow and the scaled box.
// A shared focal point keeps the edges covered as a card changes aspect ratio.
export function cropStyle({ x = 50, y = 50, zoom = 1 } = {}) {
  const point = `${x}% ${y}%`;
  return { objectPosition: point, transformOrigin: point, transform: `scale(${zoom})` };
}

export function panCrop(crop, width, height, ratio, dx, dy) {
  const shift = (value, delta, overflow) => overflow < 1 ? value
    : Math.min(100, Math.max(0, value - delta * 100 / overflow));
  return {
    x: shift(crop.x, dx, Math.max(width, height * ratio) * crop.zoom - width),
    y: shift(crop.y, dy, Math.max(height, width / ratio) * crop.zoom - height),
    zoom: crop.zoom,
  };
}

export async function prepareCover(file) {
  if (!file.size || file.size > 20 * 1024 * 1024) throw new Error('請選擇 20 MB 以內的照片。');
  // WebKit may omit the MIME type for a local photo. Still require a successful decode and re-encode it.
  const supported = file.type ? /^image\/(jpeg|png|webp|heic|heif)$/i.test(file.type)
    : /\.(jpe?g|png|webp|heic|heif)$/i.test(file.name);
  if (!supported) throw new Error('請選擇 JPG、PNG 或 WebP 照片。');
  const src = URL.createObjectURL(file);
  const image = new Image();
  try {
    image.src = src;
    try { await image.decode(); }
    catch { throw new Error('無法開啟這張照片，請改用 JPG、PNG 或 WebP。'); }
    const longSide = Math.max(image.naturalWidth, image.naturalHeight);
    if (!longSide) throw new Error('無法讀取照片尺寸。');
    const canvas = document.createElement('canvas');
    const context = canvas.getContext('2d', { alpha: false });
    if (!context) throw new Error('目前無法處理照片，請重新開啟 App。');
    // Re-encoding also removes location metadata. Keep the uncropped frame so it can be repositioned.
    for (const size of [1600, 1200, 900, 640]) {
      const scale = Math.min(1, size / longSide);
      canvas.width = Math.max(1, Math.round(image.naturalWidth * scale));
      canvas.height = Math.max(1, Math.round(image.naturalHeight * scale));
      context.fillStyle = '#fff';
      context.fillRect(0, 0, canvas.width, canvas.height);
      context.drawImage(image, 0, 0, canvas.width, canvas.height);
      const data = canvas.toDataURL('image/jpeg', .84);
      if (data.startsWith('data:image/jpeg;base64,') && data.length < 512 * 1024 * 4 / 3) {
        return data.slice(data.indexOf(',') + 1);
      }
    }
    throw new Error('照片壓縮失敗，請選擇另一張照片。');
  } finally { URL.revokeObjectURL(src); }
}
