import { test, expect } from '@playwright/test';
import { skipCompanionIntroduction } from './support/companion';
import { markCurrentReleaseSeen } from './support/releaseNotes';
import { clearEmulatorDatabase, clearEmulatorStorage, seedTestTrip, storageObjectExists, uploadEmulatorStorageObject } from './support/emulator';
import { PDF_BYTES, PNG_1X1 } from './support/tickets';

const room = 'offline-pack-room';
const prefix = `rooms/${room}/tickets`;
const path = `${prefix}/entry/pass.png`;
const documentPath = `${prefix}/rail/pass.pdf`;
const base = { dayId: 'Day 1', audienceType: 'all', ticketType: 'attachment' };

test.beforeEach(async () => {
  await clearEmulatorDatabase();
  await clearEmulatorStorage(prefix);
  await seedTestTrip(room, {
    members: ['Alice', 'Bob'],
    tickets: [
      { ...base, id: 'entry', title: '入園憑證', attachmentKind: 'image', storagePath: path },
      { ...base, id: 'rail', title: '車票證明', attachmentKind: 'pdf', storagePath: documentPath },
      { ...base, id: 'mobile', title: '動態票', ticketType: 'external-app', dynamicCode: true, appName: 'Rail' },
    ],
  });
  await uploadEmulatorStorageObject(path, PNG_1X1, 'image/png');
  await uploadEmulatorStorageObject(documentPath, PDF_BYTES, 'application/pdf');
});

test.afterEach(async () => {
  await clearEmulatorStorage(prefix);
  await clearEmulatorDatabase();
});

test('travel pack opens opt-in images and PDF offline, and clears only local copies', async ({ page, context }) => {
  await markCurrentReleaseSeen(page);
  await page.goto('/');
  const card = page.locator(`[data-testid="trip-card"][data-room-id="${room}"]`);
  await card.click();
  await expect(page.getByTestId('active-trip-view')).toBeVisible();
  await skipCompanionIntroduction(page);
  await page.locator('[data-testid="ticket-tab-button"]:visible').click();
  await page.getByRole('button', { name: '離線旅行包' }).click();
  const editor = page.getByRole('dialog', { name: '離線旅行包' });
  await expect(editor.getByRole('checkbox')).toHaveCount(2);
  await expect(editor.getByText(/另有 1 張需連線/)).toBeVisible();
  const image = editor.getByRole('checkbox', { name: /入園憑證/ });
  await expect(image).not.toBeChecked();
  await image.check();
  await editor.getByRole('checkbox', { name: /車票證明/ }).check();
  await editor.getByLabel(/緊急聯絡/).fill('旅伴集合處');
  await editor.getByRole('button', { name: '下載至此裝置' }).click();
  await expect(editor.getByRole('status')).toContainText('已保存行程與 2 張票券');
  await editor.getByRole('button', { name: '關閉離線旅行包' }).click();
  await page.getByTestId('back-to-lobby').click();
  await expect(card.getByTestId('offline-cache-status')).toBeVisible();
  await context.setOffline(true);
  await card.click();
  const pack = page.getByTestId('offline-pack');
  await expect(pack).toContainText('旅伴集合處');
  await expect(pack).not.toContainText('動態票');
  await expect(pack.getByRole('link', { name: /Day 1 · 車票證明 開啟 PDF/ })).toHaveAttribute('href', /^blob:/);
  const download = pack.getByRole('link', { name: '下載 車票證明 PDF' });
  await expect(download).toHaveAttribute('download', 'ticket.pdf');
  await expect(download).toHaveAttribute('href', `data:application/pdf;base64,${PDF_BYTES.toString('base64')}`);
  await pack.getByRole('button', { name: /入園憑證/ }).click();
  const preview = page.getByTestId('fullscreen-ticket-modal');
  await expect(preview.getByRole('img')).toHaveAttribute('src', `data:image/png;base64,${PNG_1X1.toString('base64')}`);
  await expect(preview.getByRole('img')).toHaveJSProperty('naturalWidth', 1);
  await preview.getByRole('button', { name: '關閉票券' }).click();
  await page.getByTestId('offline-preview-clear-cache').click();
  await page.getByTestId('confirm-accept').click();
  await expect(page.getByTestId('travel-lobby')).toBeVisible();
  await expect.poll(() => page.evaluate(() => new Promise<number>((resolve, reject) => {
    const request = indexedDB.open('travel-offline-packs');
    request.onerror = () => reject(request.error);
    request.onsuccess = () => {
      const count = request.result.transaction('packs').objectStore('packs').count();
      count.onsuccess = () => resolve(count.result);
      count.onerror = () => reject(count.error);
      request.result.close();
    };
  }))).toBe(0);
  expect(await storageObjectExists(path)).toBe(true);
  expect(await storageObjectExists(documentPath)).toBe(true);
});
