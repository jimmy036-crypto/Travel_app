import { expect, test, type Page } from '@playwright/test';
import { skipCompanionIntroduction } from './support/companion';
import { clearEmulatorDatabase, readEmulatorData, seedTestTrip } from './support/emulator';

const room = 'e2escheduleguard0001';
const times = ['09:00', '09:40', '10:20', '13:00', '14:00', '15:00', '16:00'];
const appointment = '陶藝預約';
const stops = times.map((time, index) => ({
  id: `guard-${index}`, name: index === 2 ? appointment : `海線第${index + 1}站`,
  time, stayTime: '30', lat: 25 + index / 100, lng: 121.4,
  nextLeg: { mode: index < 2 || index === 5 ? 'WALK' : 'AUTO', mins: 10 },
}));
type Saved = { id: string; time: string; timeLocked?: boolean; bufferMinutes?: number; openTime?: string; closeTime?: string };
const read = () => readEmulatorData<Saved[]>(`rooms/${room}/itinerary/Day 1`);

async function open(page: Page, locked: boolean) {
  await clearEmulatorDatabase();
  await seedTestTrip(room, {
    startDate: '2099-09-20', endDate: '2099-09-20',
    itinerary: { 'Day 1': stops.map((stop, i) => locked && i === 2 ? { ...stop, timeLocked: true, bufferMinutes: 15 } : stop) },
  });
  await page.goto(`/?room=${room}`);
  await skipCompanionIntroduction(page);
}

test('booking and buffer persist through reload without moving other stops, with warnings before apply', async ({ page }) => {
  await open(page, false);
  const card = page.getByTestId('place-card').filter({ hasText: appointment }).first();
  const details = card.getByTestId('place-details-trigger');
  if (await details.isVisible()) await details.click();
  else await card.click();
  await page.getByTestId('place-detail-edit-button').click();
  const editor = page.getByRole('dialog', { name: '編輯景點' });
  await editor.getByLabel('固定預約時間').check();
  await editor.getByLabel('緩衝分鐘').fill('15');
  await editor.getByText('設定營業時段', { exact: true }).click();
  await editor.getByLabel('營業開始').fill('10:45');
  await editor.getByLabel('營業結束').fill('18:00');
  await editor.getByRole('button', { name: '儲存變更' }).click();
  await expect(editor).toHaveCount(0);
  await expect.poll(async () => (await read())?.[2]).toMatchObject({
    timeLocked: true, time: '10:20', openTime: '10:45', closeTime: '18:00',
  });
  const saved = await read();
  expect(Number(saved![2].bufferMinutes)).toBe(15);
  expect(saved!.map(s => s.time)).toEqual(times);
  await page.reload();
  await skipCompanionIntroduction(page);

  await page.getByTestId('day-pace').click();
  const pace = page.getByRole('dialog', { name: /行程負擔/ });
  await expect(pace).toContainText('晚到 15 分');
  await expect(pace).toContainText('09:55');
  await expect(pace).toContainText('10:45 開門');
  await pace.getByRole('button', { name: '關閉' }).click();

  await page.getByRole('button', { name: '調整 Day 1 抵達時間' }).click();
  const preview = page.getByRole('dialog', { name: '調整抵達時間' });
  await expect(preview).toContainText('已鎖定');
  await expect(preview).toContainText('晚到 15 分');
  await preview.getByRole('button', { name: '取消' }).click();
  expect(await read()).toEqual(saved);

  await page.getByRole('button', { name: '智慧排路線' }).first().click();
  const segment = page.getByRole('dialog', { name: '分段排路線' });
  await expect(segment.getByLabel('區段起點')).toHaveValue('2');
  await expect(segment.getByLabel('區段終點')).toHaveValue('5');
  await segment.getByLabel('區段起點').selectOption('1');
  await expect(segment.getByRole('alert')).toContainText('已鎖定');
  const analyze = segment.getByRole('button', { name: '預覽路線' });
  await expect(analyze).toBeDisabled();
  await segment.getByLabel('區段起點').selectOption('2');
  await segment.getByLabel('區段終點').selectOption('6');
  await expect(segment.getByRole('alert')).toContainText('自訂交通');
  await expect(analyze).toBeDisabled();
  await segment.getByRole('button', { name: '取消' }).click();
  expect(await read()).toEqual(saved);
});

test('delay can stay private, and explicit time changes stop at the first booking', async ({ page }) => {
  await open(page, true);
  const baseline = await read();
  await page.getByRole('button', { name: '旅行中', exact: true }).click();
  const travel = page.getByTestId('travel-day');
  const delay = travel.getByRole('button', { name: '延長停留' });
  const dialog = page.getByRole('dialog', { name: '延長停留' });
  await delay.click();
  await expect(dialog).toContainText('09:40 → 09:55');
  await expect(dialog).toContainText('10:20 固定');
  await expect(dialog).toContainText('可能晚到 30 分鐘');
  await dialog.getByRole('button', { name: '只記錄延長 15 分鐘' }).click();
  await expect(dialog).toHaveCount(0);
  expect(await read()).toEqual(baseline);
  await delay.click();
  await dialog.getByRole('button', { name: '＋30 分' }).click();
  await expect(dialog).toContainText('09:40 → 10:10');
  await expect(dialog).toContainText('可能晚到 45 分鐘');
  expect(await read()).toEqual(baseline);
  await dialog.getByRole('button', { name: '確認調整 1 站時間' }).click();
  await expect(dialog).toHaveCount(0);
  const expected = baseline!.map((stop, index) => index === 1 ? { ...stop, time: '10:10' } : stop);
  await expect.poll(read).toEqual(expected);
});
