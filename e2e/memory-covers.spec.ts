import { expect, test, type Page, type TestInfo } from '@playwright/test';
import { clearEmulatorDatabase, clearEmulatorStorage, listEmulatorStorageObjects, readEmulatorData } from './support/emulator';
import { coastPhotoRoot, coastRoom, seedJournalAtlas } from './support/journal-atlas';
import { markCurrentReleaseSeen } from './support/releaseNotes';

const prefs = `personalTravel/e2e-owner/covers/${coastRoom}`;
const reader = (page: Page) => page.getByTestId('memory-detail');
const editor = (page: Page) => page.getByRole('dialog', { name: '更換封面' });
const card = (page: Page) => page.getByTestId('memory-card').filter({ hasText: '花蓮海線' });
const current = () => readEmulatorData<{ kind: string; revision: number; photoId?: string; x: number; zoom: number }>(prefs);

async function capture(page: Page, info: TestInfo, name: string) {
  const path = info.outputPath(`cover-${name}.png`);
  await page.screenshot({ path, animations: 'disabled', scale: 'css' });
  await info.attach(name, { path, contentType: 'image/png' });
}

async function open(page: Page) {
  await card(page).getByRole('button', { name: /重溫這趟旅行/ }).click();
  await reader(page).getByRole('button', { name: '更換封面' }).click();
  await expect(editor(page)).toBeVisible();
}

async function save(page: Page) {
  const [response] = await Promise.all([
    page.waitForResponse((r) => r.request().method() === 'POST' && r.url().endsWith('/saveMemoryCover')),
    editor(page).getByRole('button', { name: '儲存封面' }).click(),
  ]);
  expect(response.status()).toBe(200);
  await expect(reader(page).getByText('封面已更新')).toBeVisible();
  await reader(page).getByRole('button', { name: '關閉回憶' }).click();
  await expect(card(page)).toBeVisible();
}

test.beforeEach(async ({ page }) => {
  await clearEmulatorDatabase();
  await seedJournalAtlas();
  await markCurrentReleaseSeen(page);
  await page.addInitScript(() => localStorage.setItem('travel-app-seen-onboarding-v1', 'true'));
  await page.goto('/?view=memories');
  await expect(card(page).getByRole('img', { name: '從車窗看海' })).toHaveAttribute('src', /^blob:/);
});
test.afterEach(async () => { await clearEmulatorStorage(coastPhotoRoot); await clearEmulatorDatabase(); });

test('choose art, cancel changes and switch back to an archived photo without editing the diary', async ({ page }, info) => {
  const memory = `personalTravel/e2e-owner/memories/${coastRoom}`;
  const before = await readEmulatorData(memory);
  await capture(page, info, 'journal');
  await open(page);
  const sheet = editor(page);
  await sheet.getByRole('button', { name: '旅行插圖' }).click();
  await expect(sheet.getByRole('button', { name: /^選擇插圖/ })).toHaveCount(24);
  const fuji = sheet.getByRole('button', { name: '選擇插圖：富士晴空' });
  await fuji.scrollIntoViewIfNeeded();
  await capture(page, info, 'art');
  await fuji.click();
  const print = sheet.getByRole('img', { name: '富士晴空' });
  await expect(print).toBeVisible();
  await expect(print).toBeInViewport();
  await capture(page, info, 'selected');
  await save(page);
  await expect(card(page).locator('[data-print="fuji"]')).toBeVisible();
  await page.reload();
  await expect(card(page).locator('[data-print="fuji"]')).toBeVisible();
  await open(page);
  await sheet.getByRole('button', { name: '自動選圖' }).click();
  await sheet.getByRole('button', { name: '取消' }).click();
  expect(await current()).toMatchObject({ kind: 'art', artId: 'fuji', revision: 1 });
  await reader(page).getByRole('button', { name: '更換封面' }).click();
  await sheet.getByRole('button', { name: '旅程照片' }).click();
  await sheet.getByRole('button', { name: '選擇照片：從車窗看海' }).click();
  await sheet.getByRole('slider').press('End');
  await save(page);
  expect(await current()).toMatchObject({ kind: 'archive', photoId: 'coast', revision: 2, zoom: 3 });
  await expect(card(page).getByRole('img')).toHaveCSS('transform', 'matrix(3, 0, 0, 3, 0, 0)');
  expect(await readEmulatorData(memory)).toEqual(before);
});

test('private upload is cropped, reopened and removed on automatic reset without deleting the source', async ({ page }, info) => {
  await open(page);
  const sheet = editor(page);
  const input = sheet.getByLabel('選擇封面檔案');
  await input.setInputFiles({ name: 'bad.jpg', mimeType: 'image/jpeg', buffer: Buffer.from('not-a-jpeg') });
  await expect(sheet.getByRole('alert')).toContainText('無法開啟');
  await input.setInputFiles('e2e/support/journal-coast.webp');
  const preview = sheet.getByRole('img', { name: '新上傳的照片' });
  await expect.poll(() => preview.evaluate((img: HTMLImageElement) => img.naturalWidth)).toBeGreaterThan(0);
  await sheet.getByRole('button', { name: '預覽方形封面' }).click();
  await sheet.getByRole('slider').press('End');
  const area = sheet.getByRole('group', { name: /封面預覽/ });
  const box = (await area.boundingBox())!;
  await page.mouse.move(box.x + box.width / 2, box.y + box.height / 2);
  await page.mouse.down();
  await page.mouse.move(box.x + box.width * .8, box.y + box.height * .6, { steps: 6 });
  await page.mouse.up();
  await expect(preview).not.toHaveCSS('object-position', '50% 50%');
  await capture(page, info, 'crop');
  await save(page);
  const uploaded = await current();
  if (!uploaded?.photoId) throw new Error('Saved cover has no uploaded photo ID');
  expect(uploaded).toMatchObject({ kind: 'upload', zoom: 3, revision: 1 });
  expect(uploaded.x).toBeLessThan(50);
  await page.reload();
  await expect(card(page).getByRole('img', { name: '自訂封面' })).toHaveCSS('transform', 'matrix(3, 0, 0, 3, 0, 0)');
  await open(page);
  await sheet.getByRole('button', { name: '重設裁切' }).click();
  await save(page);
  expect(await current()).toMatchObject({ photoId: uploaded.photoId, zoom: 1, x: 50, revision: 2 });
  await open(page);
  await sheet.getByRole('button', { name: '自動選圖' }).click();
  await expect(sheet.getByText(/旅程原照會保留/)).toBeVisible();
  await save(page);
  await expect(card(page).getByRole('img', { name: '從車窗看海' })).toHaveAttribute('src', /^blob:/);
  await expect.poll(async () => (await listEmulatorStorageObjects(coastPhotoRoot)).map((object) => object.name))
    .toEqual([`${coastPhotoRoot}/coast-cover/coast`]);
});
