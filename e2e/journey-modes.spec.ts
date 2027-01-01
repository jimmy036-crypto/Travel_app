import { expect, test, type TestInfo, type Page } from '@playwright/test';
import { clearEmulatorDatabase, readEmulatorData, writeEmulatorData, seedTestTrip, E2E_AUTH_UID } from './support/emulator';
import { markCurrentReleaseSeen } from './support/releaseNotes';

// Pin both sides of the simulated trip, independent of the Node runner's local time.
test.use({ timezoneId: 'Asia/Taipei' });

const room = 'journey-live-room';
const memoryPath = `personalTravel/${E2E_AUTH_UID}/memories/${room}`;
const plan = () => readEmulatorData<Record<string, { id: string; time: string }[]>>(`rooms/${room}/itinerary`);
const entry = (id: string, name: string, time: string) => ({
  id, name, time, stayTime: '60', lat: 25.028, lng: 121.53, address: '花蓮縣壽豐鄉',
  nextLeg: { mode: 'WALK', mins: 15 },
});

async function capture(page: Page, info: TestInfo, step: string) {
  await page.screenshot({ path: info.outputPath(`journey-${step}.png`), scale: 'css', animations: 'disabled' });
}

test.beforeEach(async ({ page }) => {
  await clearEmulatorDatabase();
  await seedTestTrip(room, {
    title: '花蓮的山與海', startDate: '2034-09-20', endDate: '2034-09-22',
    members: ['Alice', 'Bob'],
    itinerary: {
      'Day 1': [entry('hotel', '海邊小屋', '15:00')],
      'Day 2': [
        { ...entry('stop1', '鯉魚潭', '09:00'), parkingPlan: { name: '湖畔停車場', location: { lat: 23.9, lng: 121.5 }, walkingMinutes: 6 } },
        { ...entry('stop2', '漁港午餐', '12:00'), timeLocked: true, bufferMinutes: 10 },
        entry('stop3', '海岸咖啡', '14:00'),
      ],
      'Day 3': [entry('last', '松園別館', '10:00')],
    },
    tickets: [{ id: 'meal', dayId: 'Day 2', title: '預約憑證', audienceType: 'all', ticketType: 'external-app', appName: 'Booking' }],
  });
  await page.route('https://api.open-meteo.com/**', route => route.fulfill({
    json: { timezone: 'Asia/Taipei', daily: {
      time: ['2034-09-21'], temperature_2m_min: [22], temperature_2m_max: [27],
      precipitation_probability_max: [35],
    } },
  }));
  await markCurrentReleaseSeen(page);
  await page.addInitScript(() => localStorage.setItem('travel-app-seen-onboarding-v1', 'true'));
  await page.clock.setFixedTime(new Date('2034-09-21T09:20:00+08:00'));
  await page.goto(`/?room=${room}`);
  await page.getByTestId('companion-picker').getByRole('button', { name: 'Alice', exact: true }).click();
  await expect(page.getByTestId('companion-picker')).toHaveCount(0);
});

test('today, parking, quick expense and personal visits leave the shared schedule unchanged', async ({ page }, info) => {
  const original = await plan();
  const live = page.getByTestId('travel-day');
  await expect(live.getByRole('heading', { name: '鯉魚潭' })).toBeVisible();
  await expect(live.getByRole('link', { name: '導航至停車場' })).toHaveAttribute('href', /23.9%2C121.5/);
  await expect(live.getByText(/預約憑證/)).toBeVisible();
  await capture(page, info, 'live');
  await live.getByRole('button', { name: '記停車位' }).click();
  const parking = page.getByRole('dialog', { name: '我的停車位置' });
  await parking.getByLabel('樓層與車位').fill('B2 黃區 36');
  await parking.getByLabel('停車計時').selectOption('60');
  await parking.getByRole('button', { name: '儲存停車位置' }).click();
  await expect(live.getByText(/我的車位/)).toContainText('60 分');
  await live.getByRole('button', { name: '快速記帳' }).click();
  await expect(page.getByTestId('expense-item-input')).toHaveValue('鯉魚潭');
  await expect(page.getByTestId('expense-payer-select')).toHaveValue('Alice');
  await page.getByTestId('expense-local-cost-input').fill('80');
  await page.getByTestId('expense-save-button').click();
  await expect(page.getByTestId('expense-save-button')).toHaveCount(0);
  await live.getByRole('button', { name: '我已抵達' }).click();
  await page.clock.setFixedTime(new Date('2034-09-21T10:40:00+08:00'));
  await live.getByRole('button', { name: '結束停留' }).click();
  await live.getByRole('button', { name: '個人跳過' }).click();
  await page.getByRole('button', { name: '回憶', exact: true }).click();
  const review = page.getByTestId('journey-review');
  await expect(review).toContainText('1 站到訪');
  await expect(review).toContainText('停留 80 分鐘');
  await expect(review).toContainText('09:20 — 10:40');
  await expect(review).toContainText('1 站跳過');
  await capture(page, info, 'review');
  expect(await plan()).toEqual(original);
  expect(await readEmulatorData(memoryPath)).toBeNull();
  await review.getByRole('button', { name: '整理並收進回憶' }).click();
  await expect(page.getByRole('checkbox', { name: /帶入本機/ })).toBeChecked();
  await page.getByRole('button', { name: '收好這趟旅行' }).click();
  await expect.poll(() => readEmulatorData(memoryPath)).toMatchObject({
    archived: true, visits: { 'Day%202~stop1': { status: 'visited' }, 'Day%202~stop2': { status: 'missed' } },
  });
  expect(await plan()).toEqual(original);
});

test('indoor backup replaces only the chosen stop and keeps the original for later', async ({ page }) => {
  const original = await plan();
  const pending = `rooms/${room}/meta/pendingPlaces`;
  await writeEmulatorData(`${pending}/rain`, { name: '室內展覽', indoor: true });
  await page.getByRole('button', { name: /改去備案/ }).click();
  const dialog = page.getByRole('dialog', { name: '改去備案' });
  await dialog.getByLabel('從待安排選擇').selectOption('rain');
  expect(await plan()).toEqual(original);
  await dialog.getByRole('button', { name: '確認替換景點' }).click();
  await expect(dialog).toHaveCount(0);
  await expect.poll(() => readEmulatorData(pending)).toEqual({ stop1: { ...original!['Day 2'][0], fromSchedule: true } });
  expect((await plan())?.['Day 2']).toEqual([
    expect.objectContaining({ time: '09:00', name: '室內展覽' }), ...original!['Day 2'].slice(1),
  ]);
});

test('day selection is respected, move requires confirmation and preserves all clock times', async ({ page }, info) => {
  const original = await plan();
  await page.getByRole('button', { name: '規劃', exact: true }).click();
  await capture(page, info, 'plan');
  await page.getByTestId(/^(desktop-day-button|itinerary-day-switch-button)$/).last().click();
  await page.getByRole('button', { name: /回到今天/ }).click();
  await page.getByRole('button', { name: '旅行中', exact: true }).click();
  await page.getByRole('button', { name: '移到明天', exact: true }).click();
  const dialog = page.getByRole('dialog', { name: '移到明天' });
  await dialog.getByLabel(/插入 Day 3/).selectOption('0');
  expect(await plan()).toEqual(original);
  await dialog.getByRole('button', { name: '確認移到明天' }).click();
  await expect.poll(async () => (await plan())?.['Day 3']?.map(s => s.time)).toEqual(['09:00', '10:00']);
  expect((await plan())?.['Day 2'].map(s => s.time)).toEqual(['12:00', '14:00']);
});
