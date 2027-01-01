import { expect, test } from '@playwright/test';
import { skipCompanionIntroduction } from './support/companion';
import { clearEmulatorDatabase, E2E_AUTH_UID, readEmulatorData, seedTestTrip, writeEmulatorData } from './support/emulator';

const room = 'e2eplannerroom0001';
const queuePath = `rooms/${room}/meta/pendingPlaces`;
const original = [
  { id: 'hotel', name: '旅館', time: '09:00', stayTime: '30' },
  { id: 'lunch', name: '預約午餐', time: '13:00', timeLocked: true, stayTime: '60' },
];
type Waiting = { id: string; name: string; votes?: Record<string, boolean> };
async function pending() {
  return Object.values(await readEmulatorData<Record<string, Waiting>>(queuePath) || {});
}

test('shared waiting list imports only public place fields, syncs votes and preserves reservations on placement', async ({ page }, info) => {
  await clearEmulatorDatabase();
  await seedTestTrip(room, { startDate: '2034-09-20', endDate: '2034-09-22', itinerary: { 'Day 1': original } });
  await writeEmulatorData(`personalTravel/${E2E_AUTH_UID}/collections/one`, {
    title: '我的想去清單',
    items: {
      cafe: { name: '山景咖啡', city: '台北市', note: '私人筆記', sourceRoomId: 'other-room' },
      unselected: { name: '不公開的地點', city: '台中市' },
    },
  });
  await page.goto(`/?room=${room}`);
  await expect(page.getByTestId('active-trip-view')).toBeVisible();
  await skipCompanionIntroduction(page);
  await page.getByRole('button', { name: '待安排', exact: true }).first().click();
  const sheet = page.getByRole('dialog', { name: '待安排', exact: true });
  await sheet.getByRole('button', { name: '從收藏加入' }).click();
  const chooser = page.getByRole('dialog', { name: '從收藏加入' });
  await chooser.getByRole('checkbox', { name: /山景咖啡/ }).check();
  await chooser.getByRole('button', { name: '加入待安排（1）' }).click();
  await expect(sheet).toBeVisible();
  await expect.poll(async () => (await pending()).map((place) => place.name)).toEqual(['山景咖啡']);
  expect(JSON.stringify(await pending())).not.toMatch(/私人筆記|other-room|不公開的地點/);
  const first = (await pending())[0];
  await writeEmulatorData(`${queuePath}/${first.id}/votes/companion`, true);
  await sheet.getByRole('button', { name: '我也想去山景咖啡，1 票' }).click();
  await expect.poll(async () => (await pending())[0]?.votes).toEqual({ companion: true, [E2E_AUTH_UID]: true });
  await sheet.getByLabel('待安排景點名稱').fill('雨天美術館');
  await sheet.getByLabel('室內備案').check();
  await sheet.getByRole('button', { name: '新增', exact: true }).click();
  await sheet.getByLabel('選擇山景咖啡').check();
  await sheet.getByLabel('選擇雨天美術館').check();
  await sheet.getByLabel('插入位置').selectOption({ label: '預約午餐 前' });
  await sheet.getByRole('button', { name: '30 分', exact: true }).click();
  await info.attach('shared waiting list', { body: await page.screenshot({ animations: 'disabled', scale: 'css' }), contentType: 'image/png' });
  await sheet.getByRole('button', { name: '排入 Day 1（2）' }).click();
  await expect(sheet).toHaveCount(0);
  await expect.poll(pending).toEqual([]);
  const stops = await readEmulatorData<Waiting[]>(`rooms/${room}/itinerary/Day 1`);
  expect(stops).toHaveLength(4);
  expect(stops?.[0]).toEqual(original[0]);
  expect(stops?.[3]).toEqual(original[1]);
  expect(stops?.slice(1, 3).map((p) => p.name).sort()).toEqual(['山景咖啡', '雨天美術館'].sort());
  for (const place of stops?.slice(1, 3) || []) {
    expect(place).toMatchObject({ stayTime: '30', time: '' });
    expect(place).not.toHaveProperty('votes');
  }

  await page.getByRole('button', { name: '新增 Day 1 景點選項' }).click();
  await page.getByLabel('插入位置').selectOption({ label: '旅館 後' });
  await page.getByRole('button', { name: '60 分', exact: true }).click();
  await page.getByRole('button', { name: '完成設定', exact: true }).click();
  await page.locator('[data-testid="place-search-box"][data-day-id="Day 1"]').getByTestId('add-emulator-place-button').click();
  const dayPath = `rooms/${room}/itinerary/Day 1`;
  await expect.poll(() => readEmulatorData(dayPath)).toHaveLength(5);
  const inserted = await readEmulatorData<Waiting[]>(dayPath);
  expect(inserted?.[1]).toMatchObject({ name: 'E2E 測試餐廳', time: '', stayTime: '60' });
  expect(inserted?.filter((_, index) => index !== 1)).toEqual(stops);
});
