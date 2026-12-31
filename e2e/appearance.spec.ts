import { skipCompanionIntroduction } from './support/companion';
import { expect, test, type Page } from '@playwright/test';

import { markCurrentReleaseSeen } from './support/releaseNotes';
import {
  clearEmulatorDatabase,
  readEmulatorData,
  seedTestTrip,
  writeEmulatorData,
} from './support/emulator';

async function seedLobby(page: Page): Promise<void> {
  await markCurrentReleaseSeen(page);
  await page.addInitScript(() => {
    localStorage.setItem('travel-app-seen-onboarding-v1', 'true');
  });
}

test.beforeEach(async ({ page }) => {
  await clearEmulatorDatabase();
  await seedTestTrip('appearance-room', {
    title: 'Appearance trip',
  });
  await seedLobby(page);
});

test('mobile navigation stays anchored and portal colors follow the current page', async ({ page }, testInfo) => {
  await page.setViewportSize({ width: 390, height: 844 });
  await page.addInitScript(() => localStorage.setItem('google-travel-custom-bg', '#102324'));
  await seedTestTrip('appearance-room', {
    title: '花蓮海線三日', destination: '花蓮', themeColor: '#e1f2ee',
    startDate: '2026-04-16', endDate: '2026-04-18',
    itinerary: {
      'Day 1': [
        { id: 'station', name: '花蓮車站', time: '09:00', stayTime: 30, nextLeg: { mode: 'DRIVE', mins: 17 } },
        { id: 'beach', name: '七星潭', time: '10:00', stayTime: 75, nextLeg: { mode: 'DRIVE', mins: 15 } },
        { id: 'meal', name: '海景午餐', time: '13:00', stayTime: 60 },
      ],
      'Day 2': [], 'Day 3': [],
    },
  });
  await page.goto('/');
  const nav = page.getByRole('navigation', { name: '旅行紀錄' });
  for (const name of ['旅行回憶', '我的足跡', '我的收藏', '我的旅程']) {
    const tab = nav.getByRole('button', { name });
    await tab.click();
    await expect(tab).toHaveAttribute('aria-current', 'page');
    await expect(nav).toHaveCSS('background-color', 'rgb(21, 40, 41)');
    const rect = await nav.boundingBox();
    expect(rect).not.toBeNull();
    expect(Math.abs(rect!.y + rect!.height - 844)).toBeLessThanOrEqual(1);
  }
  await page.getByRole('button', { name: '開啟旅程：花蓮海線三日' }).click();
  await skipCompanionIntroduction(page);
  await expect(page.getByTestId('mobile-bottom-navigation')).toHaveCSS('background-color', 'rgb(255, 255, 255)');
  await expect(page.getByTestId('place-card-title').first()).toHaveText('花蓮車站');
  const planScreenshot = testInfo.outputPath('coastal-plan.png');
  await page.screenshot({ path: planScreenshot, animations: 'disabled', scale: 'css' });
  await testInfo.attach('coastal-plan', { path: planScreenshot, contentType: 'image/png' });
  await page.getByTestId('app-settings-trigger').click();
  await page.getByTestId('app-settings-appearance').click();
  const dialog = page.getByRole('dialog', { name: '自訂外觀' });
  await expect(dialog).toHaveCSS('background-color', 'rgb(255, 255, 255)');
  await dialog.getByRole('button', { name: '夜海' }).click();
  await expect(dialog).toHaveCSS('background-color', 'rgb(21, 40, 41)');
  await page.getByTestId('appearance-done-button').click();
  await expect(page.getByTestId('mobile-nav-plan')).toHaveCSS('color', 'rgb(132, 226, 210)');
  await page.getByTestId('app-settings-trigger').click();
  await page.getByTestId('app-settings-appearance').click();
  await dialog.getByRole('button', { name: '海沫' }).click();
  await page.getByTestId('appearance-done-button').click();
  await expect(page.getByTestId('mobile-nav-plan')).toHaveCSS('color', 'rgb(0, 105, 102)');
  await page.getByTestId('back-to-lobby').click();
  await expect(nav).toHaveCSS('background-color', 'rgb(21, 40, 41)');
});

test('home settings opens the existing color selector and restores focus', async ({ page }) => {
  await page.setViewportSize({ width: 390, height: 844 });
  await page.goto('/');

  const trigger = page.getByTestId('app-settings-trigger');
  await trigger.click();
  await page.getByTestId('app-settings-appearance').click();
  const dialog = page.getByTestId('appearance-dialog');
  const input = page.getByTestId('appearance-color-input');
  await expect(dialog).toBeVisible();
  await expect(input).toBeFocused();

  await input.fill('#123456');
  await expect(page.getByTestId('travel-lobby')).toHaveCSS('background-color', 'rgb(18, 52, 86)');

  await page.keyboard.press('Escape');
  await expect(dialog).toHaveCount(0);
  await expect(trigger).toBeFocused();
  await expect(page.getByTestId('create-trip-button')).toBeVisible();
});

test('custom light surfaces stay readable when the device prefers dark mode', async ({ page }) => {
  await page.setViewportSize({ width: 390, height: 844 });
  await page.emulateMedia({ colorScheme: 'dark' });
  await page.addInitScript(() => {
    localStorage.setItem('google-travel-custom-bg', '#d8b4e2');
  });
  await writeEmulatorData('rooms/appearance-room/meta/themeColor', '#d9f3fb');

  await page.goto('/');
  for (const button of [page.getByTestId('import-trip-button')]) {
    await expect(button).toHaveCSS('color', 'rgb(0, 105, 102)');
    await expect(button).toHaveClass(/bg-\[var\(--travel-wash\)\]/);
    await expect(button).toHaveCSS('background-color', 'rgb(225, 242, 238)');
  }

  await page.goto('/?room=appearance-room');
  await skipCompanionIntroduction(page);
  const syncStatus = page.getByTestId('sync-status-indicator').first();
  await expect(syncStatus).toContainText('已同步');
  await expect(syncStatus).toHaveAttribute('data-theme', 'light');
  await expect(syncStatus).toHaveCSS('color', /^oklch\(0\.432 0\.095 166\.91/);
  await expect(syncStatus).toHaveClass(/bg-emerald-50\/95/);
  await expect(syncStatus).toHaveCSS('background-color', /^oklab\(.+ \/ 0\.95\)$/);

  const activeTab = page.getByTestId('mobile-nav-plan');
  await expect(activeTab).toHaveAttribute('aria-current', 'page');
  await expect(page.getByTestId('mobile-bottom-navigation')).toHaveCSS('background-color', 'rgb(255, 255, 255)');
  await expect(activeTab).toHaveCSS('background-color', 'rgba(0, 0, 0, 0)');
  await expect(activeTab).toHaveCSS('color', 'rgb(0, 105, 102)');
  expect(await activeTab.evaluate((tab) => {
    const marker = getComputedStyle(tab, '::before');
    return [marker.height, marker.backgroundColor];
  })).toEqual(['3px', 'rgb(0, 105, 102)']);
});

test('lobby theme controls reflow without clipping at 200% text size', async ({ page }) => {
  await page.setViewportSize({ width: 390, height: 844 });
  await page.addInitScript(() => {
    localStorage.setItem('google-travel-custom-bg', '#d8b4e2');
  });
  await page.goto('/');
  await page.addStyleTag({ content: 'html { font-size: 200% !important; }' });

  const controls = [
    page.getByRole('heading', { level: 1, name: '智の旅行' }),
    page.getByTestId('create-trip-button'),
    page.getByTestId('import-trip-button'),
    page.getByTestId('app-settings-trigger'),
  ];
  for (const control of controls) {
    await expect(control).toBeVisible();
    const overflow = await control.evaluate((element) => ({
      horizontal: element.scrollWidth - element.clientWidth,
      vertical: element.scrollHeight - element.clientHeight,
    }));
    expect(overflow.horizontal).toBeLessThanOrEqual(1);
    expect(overflow.vertical).toBeLessThanOrEqual(1);
  }
  expect(await page.evaluate(() => document.documentElement.scrollWidth - document.documentElement.clientWidth))
    .toBeLessThanOrEqual(1);

  const createBox = await page.getByTestId('create-trip-button').boundingBox();
  const importBox = await page.getByTestId('import-trip-button').boundingBox();
  expect(importBox?.y || 0).toBeGreaterThan((createBox?.y || 0) + (createBox?.height || 0) - 1);

  await page.setViewportSize({ width: 844, height: 390 });
  await page.reload();
  await expect(page.getByTestId('import-trip-button')).toBeVisible();
  await expect(page.getByTestId('app-settings-trigger')).toBeVisible();
  expect(await page.evaluate(() => document.documentElement.scrollWidth - document.documentElement.clientWidth))
    .toBeLessThanOrEqual(1);
});

test('settings appearance trigger works at desktop width and returns focus to settings', async ({ page }) => {
  await page.setViewportSize({ width: 1280, height: 720 });
  await page.goto('/');

  const settingsTrigger = page.getByTestId('app-settings-trigger');
  await settingsTrigger.click();
  await page.getByTestId('app-settings-appearance').click();
  await expect(page.getByTestId('appearance-dialog')).toBeVisible();
  await page.getByTestId('appearance-done-button').click();
  await expect(page.getByTestId('appearance-dialog')).toHaveCount(0);
  await expect(settingsTrigger).toBeFocused();
});

test('Trip Settings opens the context-aware appearance dialog and persists its color', async ({ page }) => {
  await page.goto('/?room=appearance-room');
  await skipCompanionIntroduction(page);
  const settingsTrigger = page.getByTestId('app-settings-trigger');
  await settingsTrigger.click();
  await page.getByTestId('app-settings-appearance').click();

  const dialog = page.getByTestId('appearance-dialog');
  await expect(dialog).toBeVisible();
  await expect(dialog).toContainText('旅程主題顏色');
  const input = page.getByTestId('appearance-color-input');
  await input.fill('#123456');
  await expect(page.getByTestId('active-trip-view')).toHaveCSS('background-color', 'rgb(18, 52, 86)');
  await page.getByTestId('appearance-done-button').click();
  await expect(dialog).toHaveCount(0);
  await expect(settingsTrigger).toBeFocused();

  await expect.poll(() => readEmulatorData('rooms/appearance-room/meta/themeColor'))
    .toBe('#123456');
  await page.reload();
  await skipCompanionIntroduction(page);
  await expect(page.getByTestId('active-trip-view')).toHaveCSS('background-color', 'rgb(18, 52, 86)');
});
