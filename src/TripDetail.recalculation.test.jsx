import React from 'react';
import { act, fireEvent, render, screen, waitFor } from '@testing-library/react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

import TripDetail from './TripDetail.jsx';
import { getRouteKey } from './helpers.js';
import { FIREBASE_TRIP_CAPABILITIES } from './features/trip-data/tripCapabilities.js';

const { dndHandlers, routeCalculatedHandlers, editor, toastSpies } = vi.hoisted(() => ({
  editor: { props: null },
  dndHandlers: { onDragEnd: null },
  routeCalculatedHandlers: new Map(),
  toastSpies: { info: vi.fn(), warning: vi.fn(), error: vi.fn(), success: vi.fn() },
}));

vi.mock('./firebase.js', () => ({ db: null, storage: null }));
vi.mock('@vis.gl/react-google-maps', () => ({
  useMapsLibrary: () => null,
  useMap: () => null,
  AdvancedMarker: () => null,
  Pin: () => null,
  Map: ({ children }) => <div>{children}</div>,
}));
vi.mock('@hello-pangea/dnd', () => ({
  DragDropContext: ({ children, onDragEnd }) => {
    dndHandlers.onDragEnd = onDragEnd;
    return <div>{children}</div>;
  },
  Droppable: ({ children }) => children({
    innerRef: vi.fn(),
    droppableProps: {},
    placeholder: null,
  }, {}),
  Draggable: ({ children }) => children({
    innerRef: vi.fn(),
    draggableProps: {},
    dragHandleProps: {},
  }, { isDragging: false }),
}));
vi.mock('html2canvas-pro', () => ({ default: vi.fn() }));
vi.mock('./components/UIComponents.jsx', () => ({
  MemoViewModal: () => null,
  PlaceDetailsModal: () => null,
  EditItemModal: (props) => { editor.props = props; return null; },
  CopyItemModal: () => null,
  ExpenseModal: () => null,
  SettlementModal: () => null,
  FullscreenTicketModal: () => null,
  ChecklistModal: () => null,
  ExportItineraryModal: () => null,
  SearchBox: () => null,
  Directions: ({ dayId, onRouteCalculated, itinerary }) => {
    const key = getRouteKey(itinerary[dayId]);
    routeCalculatedHandlers.set(dayId, (day, durations) => onRouteCalculated(day, durations, key));
    return null;
  },
}));
vi.mock('./components/AppSettingsMenu.jsx', () => ({ AppSettingsMenu: () => null }));
vi.mock('./components/SyncStatusIndicator.jsx', () => ({
  SyncStatusIndicator: () => null,
}));
vi.mock('./components/ui/EmptyState.jsx', () => ({ EmptyState: () => <div /> }));
vi.mock('./components/ui/Skeleton.jsx', () => ({
  SkeletonButton: () => <div />,
  SkeletonText: () => <div />,
}));
vi.mock('./components/ui/useConfirm.js', () => ({ useConfirm: () => vi.fn() }));
vi.mock('./components/ui/useToast.js', () => ({
  useToast: () => toastSpies,
}));
vi.mock('./features/expenses/ExpenseSection.jsx', () => ({
  ExpenseSection: () => <section data-testid="expense-section" />,
}));
vi.mock('./features/tickets/TicketWalletSection.jsx', () => ({
  TicketWalletSection: () => <section data-testid="ticket-section" />,
}));
vi.mock('./features/tickets/TicketEditorModal.jsx', () => ({
  TicketEditorModal: () => null,
}));

const snapshot = {
  meta: {
    title: '狀態機測試行程',
    destination: '東京',
    startDate: '2026-09-20',
    endDate: '2026-09-21',
    members: ['自己'],
    transport: '電車',
    themeColor: '#2563eb',
  },
  itinerary: {
    'Day 1': [
      { id: 'place-1', name: '景點一', time: '09:00', lat: 35.1, lng: 139.1 },
      { id: 'place-2', name: '景點二', time: '10:00', lat: 35.2, lng: 139.2 },
      { id: 'place-3', name: '景點三', time: '11:00', lat: 35.3, lng: 139.3 },
    ],
    'Day 2': [
      { id: 'place-4', name: '景點四', time: '09:00', lat: 35.4, lng: 139.4 },
      { id: 'place-5', name: '景點五', time: '10:00', lat: 35.5, lng: 139.5 },
    ],
  },
  expenses: [],
  settlements: [],
  tickets: [],
  checklist: [],
};

const createRepository = () => ({
  subscribeTrip(listener) {
    queueMicrotask(() => listener(snapshot));
    return vi.fn();
  },
  loadTrip: vi.fn(async () => snapshot),
  updateMeta: vi.fn(),
  updateItinerary: vi.fn(),
  updateExpenses: vi.fn(),
  updateSettlements: vi.fn(),
  updateTickets: vi.fn(),
  updateChecklist: vi.fn(),
  uploadAttachment: vi.fn(),
  deleteAttachment: vi.fn(),
  readAttachment: vi.fn(),
  dispose: vi.fn(),
  getCapabilities: () => FIREBASE_TRIP_CAPABILITIES,
});

const renderTrip = async () => {
  const repository = createRepository();
  render(
    <TripDetail
      tripId="firebase-trip"
      repository={repository}
      capabilities={repository.getCapabilities()}
      onBack={vi.fn()}
      onUpdateTripMeta={vi.fn()}
      onOpenReleaseNotes={vi.fn()}
      onStartFeatureTour={vi.fn()}
      onCheckUpdates={vi.fn()}
      onTourAvailabilityChange={vi.fn()}
    />,
  );
  await waitFor(() => expect(screen.getByTestId('active-trip-view')).toBeInTheDocument());
  await waitFor(() => expect(dndHandlers.onDragEnd).toBeInstanceOf(Function));
  await waitFor(() => expect(routeCalculatedHandlers.get('Day 1')).toBeInstanceOf(Function));
  return repository;
};

const reorderDay1 = () => act(() => {
  dndHandlers.onDragEnd({
    source: { droppableId: 'Day 1', index: 0 },
    destination: { droppableId: 'Day 1', index: 2 },
    reason: 'DROP',
  });
});

function recalcBadge(dayId) {
  return document
    .querySelector(`[data-testid="itinerary-day-card"][data-day-id="${dayId}"]`)
    ?.textContent || '';
}

describe('Travel estimates after itinerary reordering', () => {
  beforeEach(() => {
    dndHandlers.onDragEnd = null;
    routeCalculatedHandlers.clear();
    editor.props = null;
    toastSpies.error.mockClear();
    toastSpies.success.mockClear();
  });

  afterEach(() => {
    vi.useRealTimers();
    vi.restoreAllMocks();
  });

  it('shows pending only while a request is in flight, then settles on success', async () => {
    await renderTrip();

    reorderDay1();
    expect(recalcBadge('Day 1')).toContain('正在估算車程');

    const times = () => screen.getAllByTestId('place-card-time').slice(0, 3).map((node) => node.textContent);
    expect(times()).toEqual(['10:00', '11:00', '09:00']);
    const onRouteCalculated = routeCalculatedHandlers.get('Day 1');
    act(() => {
      onRouteCalculated('Day 1', [
        { text: '5 分鐘', value: 5, mode: 'AUTO' },
        { text: '5 分鐘', value: 5, mode: 'AUTO' },
      ]);
    });

    await waitFor(() => expect(recalcBadge('Day 1')).not.toContain('估算車程'));
    expect(times()).toEqual(['10:00', '11:00', '09:00']);
    expect(toastSpies.error).not.toHaveBeenCalled();
  });

  it('previews a new schedule, can keep a reservation, and uses the kept time for later stops', async () => {
    await renderTrip();
    const response = routeCalculatedHandlers.get('Day 1');
    act(() => response('Day 1', [{ value: 5 }, { value: 10 }]));
    fireEvent.click(screen.getByRole('button', { name: '調整 Day 1 抵達時間' }));
    const dialog = screen.getByRole('dialog', { name: '調整抵達時間' });
    expect(dialog).toHaveTextContent('09:05');
    expect(dialog).toHaveTextContent('09:15');
    fireEvent.click(screen.getByRole('checkbox', { name: '保留景點二的抵達時間' }));
    expect(dialog).toHaveTextContent('10:10');
    // An estimate arriving while we read the preview must not change the proposed times.
    act(() => response('Day 1', [{ value: 30 }, { value: 25 }]));
    expect(dialog).toHaveTextContent('10:10');
    fireEvent.click(screen.getByRole('button', { name: '套用時間' }));
    expect(screen.getAllByTestId('place-card-time').map((node) => node.textContent))
      .toEqual(['09:00', '10:00', '10:10', '09:00', '10:00']);
  });

  it('blocks an outdated preview if the schedule changes before apply', async () => {
    await renderTrip();
    fireEvent.click(screen.getByRole('button', { name: '調整 Day 1 抵達時間' }));
    expect(screen.getByRole('button', { name: '套用時間' })).toBeEnabled();
    reorderDay1();
    expect(screen.getByRole('dialog', { name: '調整抵達時間' })).toHaveTextContent('行程已更新');
    expect(screen.getByRole('button', { name: '套用時間' })).toBeDisabled();
  });

  it('ignores earlier estimates when previewing an updated order', async () => {
    await renderTrip();
    const oldRoute = routeCalculatedHandlers.get('Day 1');
    reorderDay1();
    act(() => oldRoute('Day 1', [{ value: 7 }, { value: 21 }]));
    expect(recalcBadge('Day 1')).toContain('正在估算車程');
    fireEvent.click(screen.getByRole('button', { name: '調整 Day 1 抵達時間' }));
    const dialog = screen.getByRole('dialog', { name: '調整抵達時間' });
    expect(dialog).toHaveTextContent('2 段車程暫無估算');
    expect(dialog).toHaveTextContent('10:30');
    expect(dialog).not.toHaveTextContent('10:07');
  });

  it('keeps the current estimates when an earlier request completes last', async () => {
    await renderTrip();
    const oldRoute = routeCalculatedHandlers.get('Day 1');
    reorderDay1();
    act(() => routeCalculatedHandlers.get('Day 1')('Day 1', [{ value: 4 }, { value: 8 }]));
    act(() => oldRoute('Day 1', [{ value: 7 }, { value: 21 }]));
    fireEvent.click(screen.getByRole('button', { name: '調整 Day 1 抵達時間' }));
    expect(screen.getByRole('dialog', { name: '調整抵達時間' })).toHaveTextContent('10:12');
  });

  it('keeps an explicitly saved edit when an older reorder route response arrives later', async () => {
    const repository = await renderTrip();
    reorderDay1();
    const lateResponse = routeCalculatedHandlers.get('Day 1');
    // End the product's 300 ms drag-click suppression without sleeping.
    vi.spyOn(Date, 'now').mockReturnValue(Date.now() + 300);
    const firstCard = screen.getAllByTestId('place-card')[0];
    fireEvent.click(firstCard.querySelector('[data-testid="place-action-menu-trigger"]'));
    fireEvent.click(screen.getByTestId('place-action-edit'));
    expect(editor.props.hasFollowingItems).toBe(true);
    await act(async () => editor.props.onSave({ ...editor.props.item, time: '12:00', memo: '保留後續' }, false));
    const saved = structuredClone(repository.updateItinerary.mock.lastCall[0]);
    const writeCount = repository.updateItinerary.mock.calls.length;
    expect(saved['Day 1'][0].time).toBe('12:00');
    await act(async () => lateResponse('Day 1', [
      { text: '5 分鐘', value: 5, mode: 'AUTO' },
      { text: '5 分鐘', value: 5, mode: 'AUTO' },
    ]));
    expect(repository.updateItinerary).toHaveBeenCalledTimes(writeCount);
    expect(repository.updateItinerary.mock.lastCall[0]).toEqual(saved);
    const cardTimes = screen.getAllByTestId('place-card-time').slice(0, 3).map((element) => element.textContent);
    expect(cardTimes).toEqual(saved['Day 1'].map((item) => item.time));
    expect(recalcBadge('Day 1')).not.toContain('估算車程');
  });

  it.each(['success', 'failure'])('ignores old route times during a pending edit and after %s', async (outcome) => {
    const repository = await renderTrip();
    reorderDay1();
    vi.spyOn(Date, 'now').mockReturnValue(Date.now() + 300);
    fireEvent.click(screen.getAllByTestId('place-action-menu-trigger')[0]);
    fireEvent.click(screen.getByTestId('place-action-edit'));
    const originalTimes = screen.getAllByTestId('place-card-time').slice(0, 3).map((node) => node.textContent);
    let resolveWrite;
    let rejectWrite;
    repository.updateItinerary.mockImplementationOnce(() => new Promise((resolve, reject) => {
      resolveWrite = resolve;
      rejectWrite = reject;
    }));
    let save;
    act(() => {
      // Capture rejection immediately; a failed save intentionally keeps the editor open.
      save = editor.props.onSave({ ...editor.props.item, time: '12:00' }, false).then(() => 'saved', () => 'failed');
    });
    const calls = repository.updateItinerary.mock.calls.length;
    const lateResponse = routeCalculatedHandlers.get('Day 1');
    act(() => lateResponse('Day 1', [{ value: 1 }, { value: 2 }]));
    expect(screen.getAllByTestId('place-card-time').slice(0, 3).map((node) => node.textContent)).toEqual(originalTimes);
    let result;
    await act(async () => {
      if (outcome === 'success') resolveWrite();
      else rejectWrite(new Error('synthetic write failure'));
      result = await save;
    });
    expect(result).toBe(outcome === 'success' ? 'saved' : 'failed');
    act(() => lateResponse('Day 1', [{ value: 2 }, { value: 3 }]));
    expect(repository.updateItinerary).toHaveBeenCalledTimes(calls);
    expect(screen.getAllByTestId('place-card-time').slice(0, 3).map((node) => node.textContent))
      .toEqual(outcome === 'success' ? ['12:00', ...originalTimes.slice(1)] : originalTimes);
  });

  it('settles to a one-time error toast and clears pending if nothing ever calls back (Map unavailable / timeout)', async () => {
    await renderTrip();
    vi.useFakeTimers();

    reorderDay1();
    expect(recalcBadge('Day 1')).toContain('估算車程');

    await act(async () => {
      await vi.advanceTimersByTimeAsync(10000);
    });

    expect(recalcBadge('Day 1')).not.toContain('估算車程');
    expect(toastSpies.error).toHaveBeenCalledTimes(1);
    expect(toastSpies.error).toHaveBeenCalledWith(
      expect.objectContaining({ title: expect.stringContaining('無法取得新的移動時間') }),
    );
  });

  it('settles quietly (no error toast) when the user switches away from the pending day', async () => {
    await renderTrip();
    vi.useFakeTimers();

    reorderDay1();
    expect(recalcBadge('Day 1')).toContain('正在估算車程');

    const day2Card = screen.getAllByTestId('itinerary-day-card')
      .find((node) => node.getAttribute('data-day-id') === 'Day 2');
    await act(async () => {
      fireEvent.click(day2Card);
    });

    // The Day 1 badge should now read the deferred label, not the active one,
    // and switching away must not fire the failure toast.
    expect(recalcBadge('Day 1')).toContain('切換此日後估算車程');
    expect(recalcBadge('Day 1')).not.toContain('正在估算車程');

    await act(async () => {
      await vi.advanceTimersByTimeAsync(10000);
    });
    expect(toastSpies.error).not.toHaveBeenCalled();
  });

  it('does not mark a day left with one item as needing recalculation', async () => {
    await renderTrip();

    act(() => {
      dndHandlers.onDragEnd({
        source: { droppableId: 'Day 2', index: 0 },
        destination: { droppableId: 'Day 1', index: 0 },
        reason: 'DROP',
      });
    });

    // Day 1 gained a fourth item and still needs recalculation.
    expect(recalcBadge('Day 1')).toContain('估算車程');
    // Day 2 was left with exactly one item - there is no leg to recalculate.
    expect(recalcBadge('Day 2')).not.toContain('估算車程');
  });
});
