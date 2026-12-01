import { readFile } from 'node:fs/promises';
import { resolve } from 'node:path';
import { seedTestTrip, uploadEmulatorStorageObject, writeEmulatorData } from './emulator';

const uid = 'e2e-owner';
export const coastRoom = 'journal-coast';
export const coastPhotoRoot = `travelMemories/${uid}/${coastRoom}`;
const cities: [string, string, number, number][] = [
  ['花蓮', '台灣', 23.98, 121.61], ['京都', '日本', 35.01, 135.77], ['東京', '日本', 35.68, 139.69],
  ['台北', '台灣', 25.04, 121.56], ['台南', '台灣', 22.99, 120.21], ['台中', '台灣', 24.15, 120.67],
  ['大阪', '日本', 34.69, 135.5], ['神戶', '日本', 34.69, 135.19], ['奈良', '日本', 34.68, 135.81],
  ['仙台', '日本', 38.27, 140.87], ['札幌', '日本', 43.06, 141.35], ['那霸', '日本', 26.21, 127.68],
  ['釜山', '韓國', 35.18, 129.08], ['首爾', '韓國', 37.57, 126.98], ['濟州', '韓國', 33.5, 126.53],
  ['高雄', '台灣', 22.63, 120.3], ['台東', '台灣', 22.76, 121.14], ['基隆', '台灣', 25.13, 121.74],
  ['金澤', '日本', 36.56, 136.66], ['橫濱', '日本', 35.45, 139.64], ['福岡', '日本', 33.59, 130.4],
  ['熊本', '日本', 32.8, 130.71], ['長崎', '日本', 32.75, 129.88], ['松本', '日本', 36.24, 137.97],
  ['清邁', '泰國', 18.79, 98.98], ['曼谷', '泰國', 13.76, 100.5], ['河內', '越南', 21.03, 105.85],
  ['峴港', '越南', 16.05, 108.2], ['檳城', '馬來西亞', 5.41, 100.33], ['新加坡', '新加坡', 1.35, 103.82],
];
const walk = ['車站', '小書店', '老街', '港邊', '菜市場', '公園', '展覽館', '步道', '廣場', '茶屋'];

// Synthetic private records shared by the browser acceptance scenarios.
export async function seedJournalAtlas() {
  const memories: Record<string, unknown> = {};
  for (const [index, [city, country, cityLat, cityLng]] of cities.entries()) {
    const canonical = { cityId: `journal-city-${index}`, city, country, cityLat, cityLng };
    const parts = index === 1 ? [0, 1] : [0];
    for (const part of parts) {
      const roomId = index === 0 ? coastRoom : `journal-trip-${index}-${part}`;
      const date = index === 0 ? '2026-11-11' : index === 1 ? (part ? '2024-04-08' : '2026-10-12') : `2025-09-${String(28 - index % 28).padStart(2, '0')}`;
      const title = index === 0 ? '花蓮海線' : index === 1 ? (part ? '關西春遊' : '京都秋日') : `${city}散步`;
      const note = index === 0 ? '海風一路跟著火車。' : index === 1 ? '下雨的午後，在這裡坐了一小時。' : '';
      const visits = Object.fromEntries(Array.from({ length: index === 1 ? 5 : 10 }, (_, n) => {
        const manual = index === 2 && n === 9;
        const name = manual ? '沒有城市的小書店' : index === 1 && n === 0 ? '六曜社' : `${city}${walk[n]}`;
        return [`manual~v${n}`, { name, date, status: 'visited', source: 'manual', note,
          ...(manual ? {} : canonical) }];
      }));
      memories[roomId] = { roomId, title, destination: city, startDate: date, endDate: date, archived: true, revision: 1,
        note, visits, cities: { [canonical.cityId]: canonical } };
    }
  }
  const fullItems = Object.fromEntries(Array.from({ length: 200 }, (_, index) => [`item-${String(index + 1).padStart(3, '0')}`, {
    name: `旅途中第 ${index + 1} 站`, city: '京都',
  }]));
  const collections = {
    cafes: { id: 'cafes', title: '京都喫茶店', revision: 1, items: { ashijima: { name: '喫茶葦島', city: '京都' }, shindo: { name: '進々堂', city: '京都' } } },
    full: { id: 'full', title: '旅行地點目錄', revision: 1, items: fullItems },
  };
  await writeEmulatorData(`personalTravel/${uid}`, { memories, collections });
  await seedTestTrip('journal-next-coast', {
    title: '北海岸半日散步', destination: '基隆', members: ['旅人'],
    startDate: '2026-11-28', endDate: '2026-11-28',
    itinerary: { 'Day 1': [{ id: 'harbour-walk', name: '正濱漁港', lat: 25.1517, lng: 121.7669, time: '09:30' }] },
  });
  const operationId = 'coast-cover', photoId = 'coast';
  const storagePath = `${coastPhotoRoot}/${operationId}/${photoId}`;
  const photo = { storagePath, name: '從車窗看海', contentType: 'image/webp' };
  // Finalized private objects must belong to an existing preservation operation.
  await writeEmulatorData(`travelMemoryArchives/${uid}/${coastRoom}`, {
    operation: { id: operationId, sources: { [photoId]: { status: 'saved' } } },
    summary: { state: 'complete', operationId, saved: 1, total: 1, completedAt: 1, coverPhoto: photo },
    photos: { [photoId]: photo },
  });
  const bytes = await readFile(resolve('e2e/support/journal-coast.webp'));
  await uploadEmulatorStorageObject(storagePath, bytes, 'image/webp');
  const metadata = await fetch(`http://127.0.0.1:9199/v0/b/demo-travel-e2e.appspot.com/o/${encodeURIComponent(storagePath)}`, {
    method: 'PATCH', headers: { Authorization: 'Bearer owner', 'Content-Type': 'application/json' },
    body: JSON.stringify({ metadata: { uid, operationId, photoId, roomId: coastRoom } }),
  });
  if (!metadata.ok) throw new Error(`Emulator cover metadata: ${metadata.status}`);
}
