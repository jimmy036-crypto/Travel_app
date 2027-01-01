import { act, renderHook } from '@testing-library/react';
import { beforeEach, describe, expect, it, vi } from 'vitest';

import { usePlaceActions } from './usePlaceActions.js';
import { persistItinerary } from '../../services/placesService.js';
import { previewArrivalTimes } from '../itinerary/itineraryCalculations.js';
import { deleteObject } from 'firebase/storage';

vi.mock('../../services/placesService.js', () => ({
  persistItinerary: vi.fn(async () => undefined),
}));

vi.mock('../itinerary/itineraryCalculations.js', async (importOriginal) => {
  const actual = await importOriginal();
  return {
    ...actual,
    previewArrivalTimes: vi.fn(actual.previewArrivalTimes),
  };
});

vi.mock('firebase/storage', () => ({
  ref: vi.fn((_storage, path) => ({ path })),
  deleteObject: vi.fn(async () => undefined),
}));

const createLocation = (lat = 25.033, lng = 121.565) => ({
  lat: () => lat,
  lng: () => lng,
});

const createPlaceResult = (overrides = {}) => ({
  name: '新景點',
  place_id: 'google-place-1',
  formatted_address: '台北市信義區',
  geometry: { location: createLocation() },
  ...overrides,
});

const createDeps = (overrides = {}) => {
  const deps = {
    room: {
      repository: {
        updateItinerary: (itinerary) => persistItinerary({ itinerary }),
        deleteAttachment: ({ storagePath }) => deleteObject({ path: storagePath }),
      },
      tripId: 'room-1',
    },
    data: {
      itinerary: {
        'Day 1': [
          { id: 'place-1', name: '早餐', time: '09:00', stayTime: '30', nextLeg: { mode: 'AUTO', mins: 30 } },
        ],
      },
      currentDay: 'Day 1',
      editingItemData: {
        dayId: 'Day 1',
        item: { id: 'place-1', name: '早餐', time: '09:00', stayTime: '30', nextLeg: { mode: 'AUTO', mins: 30 } },
      },
      exploreOriginItem: null,
      routeDurations: { 'Day 1': [{ mins: 20 }] },
    },
    state: {
      setItinerary: vi.fn(),
      setItineraryState: vi.fn(),
      setEditingItemData: vi.fn(),
      setBackupItin: vi.fn(),
      setSyncStatus: vi.fn(),
    },
    refs: {
      dirtyBranchesRef: { current: { itinerary: true } },
      lastLocalWriteAtRef: { current: 0 },
      placeDeleteConfirmRef: { current: false },
    },
    feedback: {
      confirm: vi.fn(async () => true),
      toast: {
        success: vi.fn(),
        error: vi.fn(),
      },
    },
    callbacks: {
      clearOptimizationSummary: vi.fn(),
      resetExploreState: vi.fn(),
      setActiveTab: vi.fn(),
    },
  };

  return {
    ...deps,
    ...overrides,
    room: { ...deps.room, ...overrides.room },
    data: { ...deps.data, ...overrides.data },
    state: { ...deps.state, ...overrides.state },
    refs: { ...deps.refs, ...overrides.refs },
    feedback: {
      ...deps.feedback,
      ...overrides.feedback,
      toast: {
        ...deps.feedback.toast,
        ...overrides.feedback?.toast,
      },
    },
    callbacks: { ...deps.callbacks, ...overrides.callbacks },
  };
};

const renderUsePlaceActions = (initialDeps = createDeps()) => {
  let deps = initialDeps;
  const view = renderHook(() => usePlaceActions(deps));

  return {
    ...view,
    deps,
    update(nextOverrides) {
      deps = createDeps({
        ...deps,
        ...nextOverrides,
        room: { ...deps.room, ...nextOverrides.room },
        data: { ...deps.data, ...nextOverrides.data },
        state: { ...deps.state, ...nextOverrides.state },
        refs: { ...deps.refs, ...nextOverrides.refs },
        feedback: {
          ...deps.feedback,
          ...nextOverrides.feedback,
          toast: {
            ...deps.feedback.toast,
            ...nextOverrides.feedback?.toast,
          },
        },
        callbacks: { ...deps.callbacks, ...nextOverrides.callbacks },
      });
      view.rerender();
      return deps;
    },
    getDeps() {
      return deps;
    },
  };
};

describe('usePlaceActions', () => {
  beforeEach(() => {
    vi.clearAllMocks();
    persistItinerary.mockResolvedValue(undefined);
    deleteObject.mockResolvedValue(undefined);
    previewArrivalTimes.mockClear();
  });

  it('adds a place from search after persistence succeeds', async () => {
    const view = renderUsePlaceActions();

    let result;
    await act(async () => {
      result = await view.result.current.addPlaceFromSearch(
        'Day 1',
        createPlaceResult({ name: '午餐' }),
        'google-place-lunch',
      );
    });

    expect(result).toBe(true);
    expect(persistItinerary).toHaveBeenCalledTimes(1);
    const persisted = persistItinerary.mock.calls[0][0].itinerary;
    expect(persisted['Day 1']).toHaveLength(2);
    expect(persisted['Day 1'][1]).toMatchObject({
      name: '午餐',
      place_id: 'google-place-lunch',
      address: '台北市信義區',
      stayTime: '0',
      nextLeg: { mode: 'AUTO', mins: 30 },
    });
    expect(view.deps.state.setItineraryState).toHaveBeenCalledWith(persisted);
    expect(view.deps.callbacks.clearOptimizationSummary).toHaveBeenCalledWith('Day 1');
    expect(view.deps.feedback.toast.success).toHaveBeenCalledWith({
      title: '景點已加入行程',
      description: '景點已加入 Day 1，行程與協作者畫面已更新。',
    });
  });

  it('returns false and keeps local state unchanged when adding from search fails', async () => {
    persistItinerary.mockRejectedValueOnce(new Error('write failed'));
    const view = renderUsePlaceActions();

    let result;
    await act(async () => {
      result = await view.result.current.addPlaceFromSearch('Day 1', createPlaceResult(), 'google-place-1');
    });

    expect(result).toBe(false);
    expect(view.deps.state.setItineraryState).not.toHaveBeenCalled();
    expect(view.deps.state.setSyncStatus).toHaveBeenLastCalledWith('error');
    expect(view.deps.feedback.toast.error).toHaveBeenCalledWith({
      title: '無法新增景點',
      description: '請檢查網路連線後再試一次。',
    });
  });

  it('uses local itinerary state when adding from search without a database room', async () => {
    const view = renderUsePlaceActions(createDeps({
      room: { repository: null, tripId: '' },
    }));

    await act(async () => {
      await view.result.current.addPlaceFromSearch('Day 1', createPlaceResult(), 'google-place-1');
    });

    expect(persistItinerary).not.toHaveBeenCalled();
    expect(view.deps.state.setItinerary).toHaveBeenCalledTimes(1);
    expect(view.deps.feedback.toast.success).toHaveBeenCalledWith({
      title: '景點已加入行程',
      description: '景點已加入 Day 1，行程與協作者畫面已更新。',
    });
  });

  it.each([
    ['before', ['新景點', '早餐']],
    ['after', ['早餐', '新景點']],
    ['end', ['早餐', '新景點']],
  ])('adds an explored place at the %s insertion point', async (position, expectedOrder) => {
    const view = renderUsePlaceActions(createDeps({
      data: {
        exploreOriginItem: { id: 'place-1' },
      },
    }));

    await act(async () => {
      await view.result.current.addExplorePlace(createPlaceResult({ rating: 4.8 }), position);
    });

    const persisted = persistItinerary.mock.calls[0][0].itinerary;
    expect(persisted['Day 1'].map((item) => item.name)).toEqual(expectedOrder);
    expect(view.deps.callbacks.resetExploreState).toHaveBeenCalledTimes(1);
    expect(view.deps.callbacks.setActiveTab).toHaveBeenCalledWith('plan');
    expect(view.deps.feedback.toast.success).toHaveBeenCalledWith({
      title: '景點已加入行程',
      description: '景點已加入 Day 1，行程與協作者畫面已更新。',
    });
  });

  it('adds an explored place only to the selected day and names that day in feedback', async () => {
    const dayOne = [
      { id: 'day-1-place', name: '第一天早餐', time: '09:00' },
    ];
    const dayTwo = [
      { id: 'day-2-place', name: '第二天早餐', time: '09:30' },
    ];
    const view = renderUsePlaceActions(createDeps({
      data: {
        itinerary: {
          'Day 1': dayOne,
          'Day 2': dayTwo,
        },
        currentDay: 'Day 2',
      },
    }));

    let result;
    await act(async () => {
      result = await view.result.current.addExplorePlace(
        createPlaceResult({ name: '第二天咖啡' }),
        'end',
      );
    });

    expect(result).toBe(true);
    expect(persistItinerary).toHaveBeenCalledTimes(1);
    const persisted = persistItinerary.mock.calls[0][0].itinerary;
    expect(persisted['Day 1']).toBe(dayOne);
    expect(persisted['Day 1']).toEqual([
      { id: 'day-1-place', name: '第一天早餐', time: '09:00' },
    ]);
    expect(persisted['Day 2'].map((item) => item.name)).toEqual([
      '第二天早餐',
      '第二天咖啡',
    ]);
    expect(view.deps.callbacks.clearOptimizationSummary).toHaveBeenCalledWith('Day 2');
    expect(view.deps.callbacks.setActiveTab).toHaveBeenCalledWith('plan');
    expect(view.deps.feedback.toast.success).toHaveBeenCalledWith({
      title: '景點已加入行程',
      description: '景點已加入 Day 2，行程與協作者畫面已更新。',
    });
  });

  it('allows only one explored-place write while an add is pending', async () => {
    let resolveWrite;
    persistItinerary.mockImplementationOnce(() => new Promise((resolve) => {
      resolveWrite = resolve;
    }));
    const view = renderUsePlaceActions();

    let firstAdd;
    let duplicateAdd;
    act(() => {
      firstAdd = view.result.current.addExplorePlace(createPlaceResult(), 'end');
      duplicateAdd = view.result.current.addExplorePlace(
        createPlaceResult({ place_id: 'google-place-2', name: '重複點擊景點' }),
        'end',
      );
    });

    expect(view.result.current.isAddingPlace).toBe(true);
    expect(persistItinerary).toHaveBeenCalledTimes(1);
    await expect(duplicateAdd).resolves.toBe(false);

    await act(async () => {
      resolveWrite();
      await firstAdd;
    });

    expect(view.result.current.isAddingPlace).toBe(false);
    expect(persistItinerary).toHaveBeenCalledTimes(1);
    expect(view.deps.callbacks.resetExploreState).toHaveBeenCalledTimes(1);
    expect(view.deps.feedback.toast.success).toHaveBeenCalledTimes(1);
  });

  it('rejects an explored place without geometry and does not start a write', async () => {
    const view = renderUsePlaceActions();

    let result;
    await act(async () => {
      result = await view.result.current.addExplorePlace(
        createPlaceResult({ geometry: null }),
        'end',
      );
    });

    expect(result).toBe(false);
    expect(view.result.current.isAddingPlace).toBe(false);
    expect(persistItinerary).not.toHaveBeenCalled();
    expect(view.deps.state.setItineraryState).not.toHaveBeenCalled();
    expect(view.deps.callbacks.resetExploreState).not.toHaveBeenCalled();
    expect(view.deps.feedback.toast.error).toHaveBeenCalledTimes(1);
    expect(view.deps.feedback.toast.error).toHaveBeenCalledWith({
      title: '無法新增景點',
      description: '地點缺少可用的位置資訊，請返回搜尋後重試。',
    });
  });

  it('keeps explore UI state when adding an explored place fails', async () => {
    persistItinerary.mockRejectedValueOnce(new Error('write failed'));
    const view = renderUsePlaceActions();

    await act(async () => {
      await view.result.current.addExplorePlace(createPlaceResult(), 'end');
    });

    expect(view.deps.callbacks.resetExploreState).not.toHaveBeenCalled();
    expect(view.deps.callbacks.setActiveTab).not.toHaveBeenCalled();
    expect(view.deps.feedback.toast.error).toHaveBeenCalledWith({
      title: '無法新增景點',
      description: '請檢查網路連線後再試一次。',
    });
  });

  it('saves an edited place and closes the editor on success', async () => {
    const view = renderUsePlaceActions();
    const updated = { id: 'place-1', name: '早午餐', time: '09:30', stayTime: '45' };

    await act(async () => {
      await view.result.current.saveEditedItem(updated, false);
    });

    const persisted = persistItinerary.mock.calls[0][0].itinerary;
    expect(persisted['Day 1'][0]).toBe(updated);
    expect(previewArrivalTimes).not.toHaveBeenCalled();
    expect(view.deps.state.setEditingItemData).toHaveBeenCalledWith(null);
    expect(view.deps.feedback.toast.success).toHaveBeenCalledWith({
      title: '景點已更新',
      description: '最新內容已同步給協作者。',
    });
  });

  it('rejects a stale drive edit after another traveler changed the arrival', async () => {
    const deps = createDeps();
    deps.data.itinerary['Day 1'][0].time = '11:00';
    const view = renderUsePlaceActions(deps);
    const draft = { ...deps.data.editingItemData.item, nextLeg: { mode: 'DRIVE', mins: 17 } };
    await expect(view.result.current.saveEditedItem(draft, false)).rejects.toThrow('重新開啟景點');
    expect(persistItinerary).not.toHaveBeenCalled();
    expect(deps.state.setEditingItemData).not.toHaveBeenCalled();
    expect(deps.data.itinerary['Day 1'][0].time).toBe('11:00');
  });

  it.each([{ timeLocked: true }, { bufferMinutes: 10 }, { openTime: '08:00' }, { closeTime: '19:00' }])(
    'rejects stale edits after someone changed booking constraints: %j', async (constraints) => {
      const deps = createDeps();
      Object.assign(deps.data.itinerary['Day 1'][0], constraints);
      const view = renderUsePlaceActions(deps);
      const draft = { ...deps.data.editingItemData.item, memo: '只改備註' };
      await expect(view.result.current.saveEditedItem(draft, false)).rejects.toThrow('重新開啟景點');
      expect(persistItinerary).not.toHaveBeenCalled();
    });

  it('rejects a cascade if a later booking was locked during a photo upload', async () => {
    const deps = createDeps();
    deps.data.itinerary['Day 1'].push({ id: 'b', time: '14:00' });
    const approved = { items: structuredClone(deps.data.itinerary['Day 1']) };
    deps.data.itinerary['Day 1'][1].timeLocked = true;
    const view = renderUsePlaceActions(deps);
    const draft = { ...deps.data.editingItemData.item, time: '11:00' };
    await expect(view.result.current.saveEditedItem(draft, true, approved)).rejects.toThrow('重新開啟景點');
    expect(persistItinerary).not.toHaveBeenCalled();
  });

  it('uses approved travel estimates and preserves newer notes on following stops', async () => {
    const deps = createDeps();
    deps.data.itinerary['Day 1'].push({ id: 'b', time: '14:00' });
    const approved = { items: structuredClone(deps.data.itinerary['Day 1']), durations: [{ value: 5 }] };
    deps.data.itinerary['Day 1'][1].memo = '新備註';
    deps.data.routeDurations['Day 1'] = [{ value: 70 }];
    const view = renderUsePlaceActions(deps);
    const draft = { ...deps.data.editingItemData.item, time: '11:00' };
    await act(async () => view.result.current.saveEditedItem(draft, true, approved));
    expect(persistItinerary.mock.calls[0][0].itinerary['Day 1'][1]).toMatchObject({ time: '11:35', memo: '新備註' });
  });

  it('recalculates later arrival times when saving a cascaded edit', async () => {
    const deps = createDeps();
    const later = { id: 'place-2', name: '預約午餐', time: '13:00', stayTime: '60' };
    deps.data.itinerary['Day 1'].push(later);
    const view = renderUsePlaceActions(deps);
    const updated = { id: 'place-1', name: '早午餐', time: '10:00', stayTime: '45' };

    await act(async () => {
      await view.result.current.saveEditedItem(updated, true);
    });

    expect(previewArrivalTimes).toHaveBeenCalledTimes(1);
    expect(previewArrivalTimes).toHaveBeenCalledWith(
      [updated, later],
      [{ mins: 20 }],
      0,
    );
    expect(persistItinerary.mock.calls[0][0].itinerary['Day 1'][1].time).toBe('11:15');
  });

  it('blocks a cascade that wraps past midnight while allowing just this stop to be saved', async () => {
    const deps = createDeps();
    const later = { id: 'place-2', name: '晚餐', time: '23:00' };
    deps.data.itinerary['Day 1'].push(later);
    const view = renderUsePlaceActions(deps);
    const updated = { id: 'place-1', time: '22:40', stayTime: 90 };
    await expect(view.result.current.saveEditedItem(updated, true)).rejects.toThrow('跨日');
    expect(persistItinerary).not.toHaveBeenCalled();
    await view.result.current.saveEditedItem(updated, false);
    expect(persistItinerary.mock.calls[0][0].itinerary['Day 1']).toEqual([updated, later]);
  });

  it.each([
    ['content only, even with true', { memo: '內容', customName: '別名' }, true],
    ['time changed, default false', { time: '10:00', stayTime: '60' }, false],
    ['equivalent minutes', { stayTime: 30, nextLeg: { mode: 'AUTO', mins: '80' } }, true],
    ['empty time', { time: '' }, true],
    ['invalid time', { time: '25:00' }, true],
  ])('preserves every other item and day: %s', async (_name, changes, cascade) => {
    const deps = createDeps();
    deps.data.itinerary['Day 1'].push(
      { id: 'place-2', time: '13:00', name: '預約午餐', memo: '不可改' },
      { id: 'place-3', time: '18:00', name: '晚餐' },
    );
    deps.data.itinerary['Day 2'] = [{ id: 'other-day', time: '08:00' }];
    const baseline = structuredClone(deps.data.itinerary);
    const view = renderUsePlaceActions(deps);
    const updated = { ...baseline['Day 1'][0], ...changes };
    await act(async () => view.result.current.saveEditedItem(updated, cascade));
    expect(previewArrivalTimes).not.toHaveBeenCalled();
    expect(persistItinerary).toHaveBeenCalledTimes(1);
    expect(persistItinerary.mock.calls[0][0].itinerary).toEqual({
      ...baseline, 'Day 1': [updated, ...baseline['Day 1'].slice(1)],
    });
    expect(deps.data.itinerary).toEqual(baseline);
  });

  it.each(['search', 'before', 'after', 'end'])('preserves all existing times and fields when adding via %s', async (position) => {
    const deps = createDeps();
    deps.data.itinerary['Day 1'].push({ id: 'booked', time: '13:00', name: '預約午餐' });
    deps.data.itinerary['Day 2'] = [{ id: 'other', time: '07:00' }];
    deps.data.exploreOriginItem = { id: 'place-1' };
    const baseline = structuredClone(deps.data.itinerary);
    const view = renderUsePlaceActions(deps);
    await act(async () => position === 'search'
      ? view.result.current.addPlaceFromSearch('Day 1', createPlaceResult(), 'synthetic')
      : view.result.current.addExplorePlace(createPlaceResult(), position));
    expect(persistItinerary).toHaveBeenCalledTimes(1);
    const result = persistItinerary.mock.calls[0][0].itinerary;
    expect(result['Day 1']).toHaveLength(3);
    expect(result['Day 1'].filter((entry) => baseline['Day 1'].some((old) => old.id === entry.id))).toEqual(baseline['Day 1']);
    expect(result['Day 2']).toEqual(baseline['Day 2']);
    expect(deps.data.itinerary).toEqual(baseline);
    expect(previewArrivalTimes).not.toHaveBeenCalled();
  });

  it('throws and shows an error toast when the edited place is missing', async () => {
    const view = renderUsePlaceActions(createDeps({
      data: {
        editingItemData: {
          dayId: 'Day 1',
          item: { id: 'missing' },
        },
      },
    }));

    await expect(act(async () => {
      await view.result.current.saveEditedItem({ id: 'missing', name: 'Missing' }, false);
    })).rejects.toThrow('Place to edit was not found.');

    expect(persistItinerary).not.toHaveBeenCalled();
    expect(view.deps.feedback.toast.error).toHaveBeenCalledWith({
      title: '無法更新景點',
      description: '請檢查網路連線後再試一次。',
    });
  });

  it('keeps the editor open and local itinerary unchanged when edit persistence fails', async () => {
    persistItinerary.mockRejectedValueOnce(new Error('write failed'));
    const view = renderUsePlaceActions();
    const updated = { id: 'place-1', name: '不應套用的新名稱', time: '10:00', stayTime: '45' };

    await expect(act(async () => {
      await view.result.current.saveEditedItem(updated, false);
    })).rejects.toThrow('write failed');

    expect(persistItinerary).toHaveBeenCalledTimes(1);
    expect(view.deps.state.setItineraryState).not.toHaveBeenCalled();
    expect(view.deps.state.setEditingItemData).not.toHaveBeenCalled();
    expect(view.deps.state.setBackupItin).not.toHaveBeenCalled();
    expect(view.deps.state.setSyncStatus).toHaveBeenLastCalledWith('error');
    expect(view.deps.feedback.toast.success).not.toHaveBeenCalled();
    expect(view.deps.feedback.toast.error).toHaveBeenCalledWith({
      title: '無法更新景點',
      description: '請檢查網路連線後再試一次。',
    });
  });

  it('does not delete a place when confirmation is cancelled', async () => {
    const view = renderUsePlaceActions(createDeps({
      feedback: { confirm: vi.fn(async () => false) },
    }));

    await act(async () => {
      await view.result.current.deleteItineraryItem('Day 1', { id: 'place-1', name: '早餐' });
    });

    expect(persistItinerary).not.toHaveBeenCalled();
    expect(deleteObject).not.toHaveBeenCalled();
    expect(view.deps.state.setItineraryState).not.toHaveBeenCalled();
    expect(view.deps.feedback.toast.success).not.toHaveBeenCalled();
    expect(view.deps.feedback.toast.error).not.toHaveBeenCalled();
  });

  it('deletes a place in the expected persistence, state, toast, and storage order', async () => {
    const events = [];
    persistItinerary.mockImplementationOnce(async () => {
      events.push('persist');
    });
    deleteObject.mockImplementationOnce(async () => {
      events.push('storage');
    });
    const view = renderUsePlaceActions(createDeps({
      state: {
        setItineraryState: vi.fn(() => events.push('state')),
      },
      feedback: {
        confirm: vi.fn(async () => {
          events.push('confirm');
          return true;
        }),
        toast: {
          success: vi.fn(() => events.push('toast')),
          error: vi.fn(),
        },
      },
    }));

    await act(async () => {
      await view.result.current.deleteItineraryItem('Day 1', {
        id: 'place-1',
        name: '早餐',
        placePhoto: { storagePath: 'places/cover.jpg' },
        resources: [{ storagePath: 'places/menu.pdf' }],
      });
    });

    expect(persistItinerary).toHaveBeenCalledTimes(1);
    expect(persistItinerary.mock.calls[0][0].itinerary['Day 1']).toEqual([]);
    expect(deleteObject).toHaveBeenCalledTimes(2);
    expect(events).toEqual(['confirm', 'persist', 'state', 'toast', 'storage']);
  });

  it('keeps local state and storage unchanged when delete persistence fails', async () => {
    persistItinerary.mockRejectedValueOnce(new Error('write failed'));
    const view = renderUsePlaceActions();

    await act(async () => {
      await view.result.current.deleteItineraryItem('Day 1', {
        id: 'place-1',
        name: '早餐',
        placePhoto: { storagePath: 'places/cover.jpg' },
      });
    });

    expect(view.deps.state.setItineraryState).not.toHaveBeenCalled();
    expect(deleteObject).not.toHaveBeenCalled();
    expect(view.deps.feedback.toast.error).toHaveBeenCalledWith({
      title: '無法刪除景點',
      description: '請檢查網路連線後再試一次。',
    });
    expect(view.deps.refs.placeDeleteConfirmRef.current).toBe(false);
  });

  it('prevents duplicate delete submissions while confirmation is pending', async () => {
    let resolveConfirm;
    const confirmPromise = new Promise((resolve) => {
      resolveConfirm = resolve;
    });
    const view = renderUsePlaceActions(createDeps({
      feedback: {
        confirm: vi.fn(() => confirmPromise),
      },
    }));

    let firstDelete;
    await act(async () => {
      firstDelete = view.result.current.deleteItineraryItem('Day 1', { id: 'place-1', name: '早餐' });
      await view.result.current.deleteItineraryItem('Day 1', { id: 'place-1', name: '早餐' });
    });

    expect(view.deps.feedback.confirm).toHaveBeenCalledTimes(1);

    await act(async () => {
      resolveConfirm(false);
      await firstDelete;
    });

    expect(persistItinerary).not.toHaveBeenCalled();
    expect(view.deps.refs.placeDeleteConfirmRef.current).toBe(false);
  });

  it('uses the latest itinerary after rerendering', async () => {
    const view = renderUsePlaceActions();
    view.update({
      data: {
        itinerary: {
          'Day 1': [
            { id: 'place-1', name: '早餐' },
            { id: 'place-2', name: '午餐' },
          ],
        },
      },
    });

    await act(async () => {
      await view.result.current.addPlaceFromSearch(
        'Day 1',
        createPlaceResult({ name: '晚餐' }),
        'google-place-dinner',
      );
    });

    const persisted = persistItinerary.mock.calls[0][0].itinerary;
    expect(persisted['Day 1'].map((item) => item.name)).toEqual(['早餐', '午餐', '晚餐']);
  });
});
