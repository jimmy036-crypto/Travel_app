import { skipCompanionIntroduction } from './support/companion';
import { expect, test, type Page } from '@playwright/test';

import {
  clearEmulatorDatabase,
  readEmulatorData,
  seedTestTrip,
} from './support/emulator';

const SAME_DAY_ROOM_ID = 'e2eitinerarydragroom0001';
const CROSS_DAY_ROOM_ID = 'e2eitinerarycrossday0001';
const LONG_LIST_ROOM_ID = 'e2eitinerarylonglist0001';

type ItineraryItem = {
  id?: string;
  name?: string;
  customName?: string;
  time?: string;
  stayTime?: string | number;
  nextLeg?: {
    mode?: string;
    mins?: number;
  };
};

function toList<T>(value: T[] | Record<string, T> | null): T[] {
  if (Array.isArray(value)) return value.filter(Boolean);
  if (value && typeof value === 'object') return Object.values(value);
  return [];
}

function dayCard(page: Page, dayId: string) {
  return page.locator(
    `[data-testid="itinerary-day-card"][data-day-id="${dayId}"]`,
  );
}

function placeCard(page: Page, dayId: string, name: string) {
  return dayCard(page, dayId)
    .getByTestId('place-card')
    .filter({ hasText: name })
    .first();
}

async function readDayItems(
  roomId: string,
  dayId: string,
): Promise<ItineraryItem[]> {
  const value = await readEmulatorData<
    ItineraryItem[] | Record<string, ItineraryItem>
  >(`rooms/${roomId}/itinerary/${dayId}`);

  return toList(value);
}

async function readDaySummary(
  roomId: string,
  dayId: string,
): Promise<Array<{ id: string; time: string }>> {
  const items = await readDayItems(roomId, dayId);

  return items.map((item) => ({
    id: String(item.id || ''),
    time: String(item.time || ''),
  }));
}

async function visibleOrder(page: Page, dayId: string): Promise<string[]> {
  const texts = await dayCard(page, dayId)
    .getByTestId('place-card-title')
    .allTextContents();

  return texts.map((text) => text.trim());
}

async function openTimePreview(page: Page, dayId: string) {
  await page.getByRole('button', { name: `調整 ${dayId} 抵達時間`, exact: true }).click();
  const preview = page.getByRole('dialog', { name: '調整抵達時間' });
  await expect(preview).toBeVisible();
  return preview;
}

async function dragOnePositionUpByKeyboard(
  page: Page,
  dayId: string,
  placeName: string,
): Promise<void> {
  const handle = placeCard(page, dayId, placeName)
    .getByTestId('place-drag-handle');

  await handle.scrollIntoViewIfNeeded();
  await handle.focus();

  await page.keyboard.press('Space');
  await page.waitForTimeout(100);
  await page.keyboard.press('ArrowUp');
  await page.waitForTimeout(100);
  await page.keyboard.press('Space');
}

async function dragByKeyboard(
  page: Page,
  dayId: string,
  placeName: string,
  direction: 'ArrowUp' | 'ArrowDown',
  moves: number,
): Promise<void> {
  const handle = placeCard(page, dayId, placeName)
    .getByTestId('place-drag-handle');
  await handle.scrollIntoViewIfNeeded();
  await handle.focus();
  await page.keyboard.press('Space');
  const clone = page.getByTestId('itinerary-drag-clone');
  await expect(clone).toContainText(placeName);
  await expect(clone).toHaveAttribute('data-mobile-layout', 'compact');
  const cloneBox = await clone.boundingBox();
  expect(cloneBox).not.toBeNull();
  expect(cloneBox?.width || 0).toBeLessThanOrEqual(241);
  expect(cloneBox?.height || 0).toBeLessThanOrEqual(72);
  await expect(clone.getByRole('button')).toHaveCount(0);
  for (let index = 0; index < moves; index += 1) {
    await page.keyboard.press(direction);
  }
  await page.keyboard.press('Space');
}

test.beforeEach(async () => {
  await clearEmulatorDatabase();
});

test('同日拖曳保留景點時間，預覽取消不改動，套用後才重算並保存', async ({
  page,
}) => {
  await seedTestTrip(SAME_DAY_ROOM_ID, {
    title: 'E2E 同日拖曳測試',
    startDate: '2026-09-20',
    endDate: '2026-09-20',
    itinerary: {
      'Day 1': [
        {
          id: 'place-a',
          name: 'E2E 第一站',
          customName: '',
          lat: 25.033,
          lng: 121.5654,
          address: '台北市信義區',
          time: '09:00',
          stayTime: '30',
          memo: '',
          tags: [],
          nextLeg: {
            mode: 'WALK',
            mins: 10,
          },
        },
        {
          id: 'place-b',
          name: 'E2E 第二站',
          customName: '',
          lat: 25.034,
          lng: 121.5664,
          address: '台北市信義區',
          time: '09:40',
          stayTime: '20',
          memo: '',
          tags: [],
          nextLeg: {
            mode: 'TRAIN',
            mins: 15,
          },
        },
        {
          id: 'place-c',
          name: 'E2E 第三站',
          customName: '',
          lat: 25.035,
          lng: 121.5674,
          address: '台北市信義區',
          time: '10:15',
          stayTime: '45',
          memo: '',
          tags: [],
          nextLeg: {
            mode: 'WALK',
            mins: 5,
          },
        },
      ],
    },
  });

  await page.goto(`/?room=${SAME_DAY_ROOM_ID}`);

  await expect(page.getByTestId('active-trip-view')).toBeVisible({
    timeout: 20_000,
  });
  await skipCompanionIntroduction(page);
  await expect(dayCard(page, 'Day 1')).toBeVisible();

  await expect
    .poll(() => visibleOrder(page, 'Day 1'), {
      timeout: 10_000,
      message: '初始行程順序應正確',
    })
    .toEqual([
      'E2E 第一站',
      'E2E 第二站',
      'E2E 第三站',
    ]);

  await dragOnePositionUpByKeyboard(
    page,
    'Day 1',
    'E2E 第三站',
  );

  await expect
    .poll(() => visibleOrder(page, 'Day 1'), {
      timeout: 10_000,
      message: '拖曳後第三站應移到第二站前面',
    })
    .toEqual([
      'E2E 第一站',
      'E2E 第三站',
      'E2E 第二站',
    ]);

  const originalTimes = [
    { id: 'place-a', time: '09:00' },
    { id: 'place-c', time: '10:15' },
    { id: 'place-b', time: '09:40' },
  ];
  const cardTimes = dayCard(page, 'Day 1').getByTestId('place-card-time');
  await expect(cardTimes).toHaveText(originalTimes.map((item) => item.time));
  await expect.poll(() => readDaySummary(SAME_DAY_ROOM_ID, 'Day 1')).toEqual(originalTimes);
  await page.reload();
  await expect(page.getByTestId('active-trip-view')).toBeVisible();
  await skipCompanionIntroduction(page);
  await expect(dayCard(page, 'Day 1').getByTestId('place-card-title')).toHaveText([
    'E2E 第一站', 'E2E 第三站', 'E2E 第二站',
  ]);
  await expect(cardTimes).toHaveText(originalTimes.map((item) => item.time));

  const preview = await openTimePreview(page, 'Day 1');
  await expect(preview).toContainText('10:30');
  await expect(cardTimes).toHaveText(originalTimes.map((item) => item.time));
  await preview.getByRole('button', { name: '取消', exact: true }).click();
  await expect(preview).toBeHidden();
  await expect(cardTimes).toHaveText(originalTimes.map((item) => item.time));
  expect(await readDaySummary(SAME_DAY_ROOM_ID, 'Day 1')).toEqual(originalTimes);

  await openTimePreview(page, 'Day 1');
  await preview.getByRole('button', { name: '套用時間', exact: true }).click();
  await expect(preview).toBeHidden();

  await expect(
    placeCard(page, 'Day 1', 'E2E 第一站')
      .getByTestId('place-card-time'),
  ).toHaveText('09:00');
  await expect(
    placeCard(page, 'Day 1', 'E2E 第三站')
      .getByTestId('place-card-time'),
  ).toHaveText('09:40');
  await expect(
    placeCard(page, 'Day 1', 'E2E 第二站')
      .getByTestId('place-card-time'),
  ).toHaveText('10:30');

  await expect
    .poll(
      () => readDaySummary(SAME_DAY_ROOM_ID, 'Day 1'),
      {
        timeout: 15_000,
        message: '手動套用後順序與時間應寫入 Database Emulator',
      },
    )
    .toEqual([
      { id: 'place-a', time: '09:00' },
      { id: 'place-c', time: '09:40' },
      { id: 'place-b', time: '10:30' },
    ]);

  await page.reload();

  await expect(page.getByTestId('active-trip-view')).toBeVisible({
    timeout: 20_000,
  });
  await skipCompanionIntroduction(page);

  await expect
    .poll(() => visibleOrder(page, 'Day 1'), {
      timeout: 10_000,
      message: '重新整理後排序應維持',
    })
    .toEqual([
      'E2E 第一站',
      'E2E 第三站',
      'E2E 第二站',
    ]);
  await expect(cardTimes).toHaveText(['09:00', '09:40', '10:30']);

  await expect(
    placeCard(page, 'Day 1', 'E2E 第二站')
      .getByTestId('place-card-time'),
  ).toHaveText('10:30');
});

test('跨日拖曳保留兩日的原始時間，手動套用只變更指定日期', async ({
  page,
}) => {
  await seedTestTrip(CROSS_DAY_ROOM_ID, {
    title: 'E2E 跨日拖曳測試',
    startDate: '2026-09-20',
    endDate: '2026-09-21',
    itinerary: {
      'Day 1': [
        {
          id: 'day1-a',
          name: 'E2E Day1 起點',
          customName: '',
          lat: 25.033,
          lng: 121.5654,
          address: '台北市信義區',
          time: '09:00',
          stayTime: '30',
          memo: '',
          tags: [],
          nextLeg: {
            mode: 'WALK',
            mins: 10,
          },
        },
        {
          id: 'day1-b',
          name: 'E2E 待跨日景點',
          customName: '',
          lat: 25.034,
          lng: 121.5664,
          address: '台北市信義區',
          time: '09:40',
          stayTime: '20',
          memo: '',
          tags: [],
          nextLeg: {
            mode: 'TRAIN',
            mins: 20,
          },
        },
      ],
      'Day 2': [
        {
          id: 'day2-a',
          name: 'E2E Day2 起點',
          customName: '',
          lat: 25.043,
          lng: 121.5754,
          address: '台北市松山區',
          time: '13:00',
          stayTime: '60',
          memo: '',
          tags: [],
          nextLeg: {
            mode: 'WALK',
            mins: 15,
          },
        },
        {
          id: 'day2-b',
          name: 'E2E Day2 終點',
          customName: '',
          lat: 25.044,
          lng: 121.5764,
          address: '台北市松山區',
          time: '14:30',
          stayTime: '30',
          memo: '',
          tags: [],
          nextLeg: {
            mode: 'WALK',
            mins: 5,
          },
        },
      ],
    },
  });

  await page.goto(`/?room=${CROSS_DAY_ROOM_ID}`);

  await expect(page.getByTestId('active-trip-view')).toBeVisible({
    timeout: 20_000,
  });
  await skipCompanionIntroduction(page);

  await expect
    .poll(
      async () =>
        await page.evaluate(
          () =>
            typeof (
              window as Window & {
                __TRAVEL_E2E__?: {
                  moveTestItineraryItem?: (
                    input: Record<string, unknown>,
                  ) => boolean;
                };
              }
            ).__TRAVEL_E2E__?.moveTestItineraryItem === 'function',
        ),
      {
        timeout: 10_000,
        message: 'TripDetail 應註冊跨日拖曳 E2E hook',
      },
    )
    .toBe(true);

  const accepted = await page.evaluate(() => {
    const e2eWindow = window as Window & {
      __TRAVEL_E2E__?: {
        moveTestItineraryItem?: (
          input: Record<string, unknown>,
        ) => boolean;
      };
    };

    return e2eWindow.__TRAVEL_E2E__?.moveTestItineraryItem?.({
      sourceDay: 'Day 1',
      destinationDay: 'Day 2',
      sourceIndex: 1,
      destinationIndex: 1,
    });
  });

  expect(accepted).toBe(true);

  const readBothDays = async () => ({
    day1: await readDaySummary(CROSS_DAY_ROOM_ID, 'Day 1'),
    day2: await readDaySummary(CROSS_DAY_ROOM_ID, 'Day 2'),
  });
  const originalTimes = {
    day1: [{ id: 'day1-a', time: '09:00' }],
    day2: [
      { id: 'day2-a', time: '13:00' },
      { id: 'day1-b', time: '09:40' },
      { id: 'day2-b', time: '14:30' },
    ],
  };
  await expect.poll(readBothDays, {
    timeout: 15_000,
    message: '跨日搬移後兩日資料應同步寫入 Emulator',
  }).toEqual(originalTimes);
  await expect(dayCard(page, 'Day 1').getByTestId('place-card-time')).toHaveText(['09:00']);

  const mobileDayTwoSwitch = page.locator(
    '[data-testid="itinerary-day-switch-button"][data-day-id="Day 2"]',
  );
  const showDayTwo = async () => {
    if (await mobileDayTwoSwitch.count()) {
      await mobileDayTwoSwitch.click();
    } else {
      await dayCard(page, 'Day 2').scrollIntoViewIfNeeded();
    }
  };
  await showDayTwo();

  await expect
    .poll(() => visibleOrder(page, 'Day 2'), {
      timeout: 10_000,
      message: '跨日搬移後 Day 2 畫面順序應正確',
    })
    .toEqual([
      'E2E Day2 起點',
      'E2E 待跨日景點',
      'E2E Day2 終點',
    ]);

  const dayTwoTimes = dayCard(page, 'Day 2').getByTestId('place-card-time');
  await expect(dayTwoTimes).toHaveText(originalTimes.day2.map((item) => item.time));
  await page.reload();
  await expect(page.getByTestId('active-trip-view')).toBeVisible();
  await skipCompanionIntroduction(page);
  await showDayTwo();
  await expect(dayCard(page, 'Day 2').getByTestId('place-card-title')).toHaveText([
    'E2E Day2 起點', 'E2E 待跨日景點', 'E2E Day2 終點',
  ]);
  await expect(dayTwoTimes).toHaveText(originalTimes.day2.map((item) => item.time));
  expect(await readBothDays()).toEqual(originalTimes);

  const preview = await openTimePreview(page, 'Day 2');
  await expect(preview).toContainText('14:15');
  await expect(preview).toContainText('14:55');
  await preview.getByRole('button', { name: '套用時間', exact: true }).click();
  await expect(preview).toBeHidden();
  await expect.poll(readBothDays).toEqual({
    day1: [{ id: 'day1-a', time: '09:00' }],
    day2: [
      { id: 'day2-a', time: '13:00' },
      { id: 'day1-b', time: '14:15' },
      { id: 'day2-b', time: '14:55' },
    ],
  });

  await expect(
    placeCard(page, 'Day 2', 'E2E 待跨日景點')
      .getByTestId('place-card-time'),
  ).toHaveText('14:15');
  await expect(
    placeCard(page, 'Day 2', 'E2E Day2 終點')
      .getByTestId('place-card-time'),
  ).toHaveText('14:55');

  await page.reload();

  await expect(page.getByTestId('active-trip-view')).toBeVisible({
    timeout: 20_000,
  });
  await skipCompanionIntroduction(page);
  await showDayTwo();
  await expect(dayTwoTimes).toHaveText(['13:00', '14:15', '14:55']);

  await expect
    .poll(() => visibleOrder(page, 'Day 2'), {
      timeout: 10_000,
      message: '重新整理後跨日順序應維持',
    })
    .toEqual([
      'E2E Day2 起點',
      'E2E 待跨日景點',
      'E2E Day2 終點',
    ]);
});

test('mobile-safe handle supports 12-item first/last moves, cancellation, scrolling, and persistence', async ({
  page,
}) => {
  const longName = '沖繩美麗海水族館 海洋博公園 熱帶夢幻中心紀念品商店';
  const items = Array.from({ length: 12 }, (_, index) => ({
    id: `long-list-${index + 1}`,
    name: index === 0 ? longName : `E2E 長清單第 ${index + 1} 站`,
    customName: '',
    time: `${String(9 + Math.floor(index / 4)).padStart(2, '0')}:${String((index % 4) * 15).padStart(2, '0')}`,
    stayTime: 10,
    tags: [],
    nextLeg: { mode: 'WALK', mins: 5 },
    ...(index === 5 ? {
      placePhoto: {
        url: 'data:image/gif;base64,R0lGODlhAQABAIAAAAAAAP///ywAAAAAAQABAAACAUwAOw==',
      },
    } : {}),
  }));
  await seedTestTrip(LONG_LIST_ROOM_ID, {
    title: 'E2E mobile long itinerary',
    itinerary: { 'Day 1': items },
  });
  await page.setViewportSize({ width: 390, height: 844 });
  await page.goto(`/?room=${LONG_LIST_ROOM_ID}`);
  await expect(page.getByTestId('active-trip-view')).toBeVisible();
  await skipCompanionIntroduction(page);

  const firstHandle = placeCard(page, 'Day 1', longName).getByTestId('place-drag-handle');
  await expect(firstHandle).toHaveCSS('touch-action', /pan-y|manipulation/);
  expect(await placeCard(page, 'Day 1', longName)
    .getByTestId('place-card-title')
    .getAttribute('data-rfd-drag-handle-draggable-id')).toBeNull();

  const scroller = page.getByTestId('itinerary-horizontal-scroll');
  await scroller.evaluate((element) => element.scrollBy({ top: 600, behavior: 'auto' }));
  await expect.poll(() => scroller.evaluate((element) => element.scrollTop)).toBeGreaterThan(0);
  await expect(page.getByTestId('itinerary-drag-clone')).toHaveCount(0);
  expect(await visibleOrder(page, 'Day 1')).toEqual(items.map((item) => item.name));

  const cancelName = items[6].name;
  const cancelHandle = placeCard(page, 'Day 1', cancelName).getByTestId('place-drag-handle');
  await cancelHandle.scrollIntoViewIfNeeded();
  await cancelHandle.focus();
  await page.keyboard.press('Space');
  await page.keyboard.press('ArrowUp');
  await page.keyboard.press('Escape');
  await expect(page.getByTestId('itinerary-drag-clone')).toHaveCount(0);
  await expect.poll(() => visibleOrder(page, 'Day 1')).toEqual(items.map((item) => item.name));

  await dragByKeyboard(page, 'Day 1', longName, 'ArrowDown', 11);
  await expect.poll(() => visibleOrder(page, 'Day 1')).toEqual([
    ...items.slice(1).map((item) => item.name),
    longName,
  ]);
  const moved = [...items.slice(1), items[0]];
  await expect(dayCard(page, 'Day 1').getByTestId('place-card-time')).toHaveText(moved.map((item) => item.time));
  await expect.poll(() => readDaySummary(LONG_LIST_ROOM_ID, 'Day 1'))
    .toEqual(moved.map(({ id, time }) => ({ id, time })));

  await dragByKeyboard(page, 'Day 1', longName, 'ArrowUp', 11);
  await expect.poll(() => visibleOrder(page, 'Day 1')).toEqual(items.map((item) => item.name));
  await expect(placeCard(page, 'Day 1', items[1].name).getByTestId('place-card-time')).toHaveText('09:15');
  await expect.poll(async () => (await readDayItems(LONG_LIST_ROOM_ID, 'Day 1'))
    .map((item) => item.id)).toEqual(items.map((item) => item.id));

  await page.reload();
  await expect(page.getByTestId('active-trip-view')).toBeVisible();
  await skipCompanionIntroduction(page);
  await expect.poll(() => visibleOrder(page, 'Day 1')).toEqual(items.map((item) => item.name));
});
