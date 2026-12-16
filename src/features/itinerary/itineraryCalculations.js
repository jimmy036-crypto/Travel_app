import { minsToTime, timeToMins } from '../../helpers.js';

export const DEFAULT_TRAVEL_MINUTES = 30;

const toFiniteNumber = (value, fallback = 0) => {
  const numericValue = Number(value);
  return Number.isFinite(numericValue) ? numericValue : fallback;
};

const toNonNegativeNumber = (value, fallback = 0) => (
  Math.max(0, toFiniteNumber(value, fallback))
);

export const isValidClockTime = (value) => (
  /^(?:[01]\d|2[0-3]):[0-5]\d$/.test(String(value || '').trim())
);

export const cloneRouteItems = (items) => (
  (Array.isArray(items) ? items : []).map((item) => ({
    ...item,
    tags: Array.isArray(item?.tags) ? [...item.tags] : [],
    resources: Array.isArray(item?.resources)
      ? item.resources.map((resource) => ({ ...resource }))
      : [],
    placePhoto: item?.placePhoto ? { ...item.placePhoto } : null,
    nextLeg: item?.nextLeg ? { ...item.nextLeg } : undefined,
  }))
);

const hasDrivingEstimate = (duration) => (
  (!duration?.mode || duration.mode === 'AUTO')
  && duration?.value != null && duration.value !== ''
  && Number.isFinite(Number(duration.value)) && Number(duration.value) >= 0
);

export const getTravelMinutesForLeg = (
  item,
  duration,
  fallbackMinutes = DEFAULT_TRAVEL_MINUTES,
) => {
  if (item?.nextLeg?.mode && item.nextLeg.mode !== 'AUTO') {
    return toNonNegativeNumber(item.nextLeg.mins, 0);
  }

  if (hasDrivingEstimate(duration)) return Number(duration.value);

  return toNonNegativeNumber(fallbackMinutes, DEFAULT_TRAVEL_MINUTES);
};

export const calculateNextArrivalTime = ({
  arrivalTime,
  stayMinutes = 0,
  travelMinutes = DEFAULT_TRAVEL_MINUTES,
} = {}) => {
  const normalizedTime = String(arrivalTime || '').trim();
  if (!isValidClockTime(normalizedTime)) return '';

  return minsToTime(
    timeToMins(normalizedTime)
    + toNonNegativeNumber(stayMinutes, 0)
    + toNonNegativeNumber(travelMinutes, 0),
  );
};

// A preview can survive note or photo updates, but not a schedule or route change.
export function sameSchedule(original, current) {
  return Array.isArray(current) && current.length === original.length && current.every((item, index) => {
    const stop = original[index];
    return item.id === stop.id && item.time === stop.time && item.stayTime === stop.stayTime
      && item.lat === stop.lat && item.lng === stop.lng
      && item.nextLeg?.mode === stop.nextLeg?.mode && item.nextLeg?.mins === stop.nextLeg?.mins;
  });
}

// The caller decides whether to apply a preview. A kept reservation becomes
// the starting point for the following leg, even when there is a long break.
export function previewArrivalTimes(items, durations, startIndex = 0, kept = new Set()) {
  const list = [...items];
  if (!Number.isInteger(startIndex) || !isValidClockTime(list[startIndex]?.time)) {
    return { items: list, error: 'MISSING_TIME', estimated: 0 };
  }

  let estimated = 0;
  for (let index = startIndex + 1; index < list.length; index += 1) {
    if (kept.has(index) && isValidClockTime(list[index].time)) continue;
    const previous = list[index - 1];
    const duration = durations?.[index - 1];
    if ((previous.nextLeg?.mode || 'AUTO') === 'AUTO' && !hasDrivingEstimate(duration)) {
      estimated += 1;
    }
    const arrival = timeToMins(previous.time)
      + toNonNegativeNumber(previous.stayTime)
      + getTravelMinutesForLeg(previous, duration);
    if (Math.round(arrival) >= 1440) {
      return { items, error: 'OVERNIGHT', estimated };
    }
    list[index] = { ...list[index], time: minsToTime(arrival) };
  }
  return { items: list, error: '', estimated };
}

export const moveArrayItem = (items, sourceIndex, destinationIndex) => {
  const list = cloneRouteItems(items);
  const from = Number(sourceIndex);
  const to = Number(destinationIndex);

  if (
    !Number.isInteger(from)
    || !Number.isInteger(to)
    || from < 0
    || from >= list.length
    || to < 0
    || to >= list.length
  ) {
    return {
      ok: false,
      noop: false,
      movedItem: null,
      items: list,
      error: 'INVALID_INDEX',
    };
  }

  if (from === to) {
    return {
      ok: true,
      noop: true,
      movedItem: list[from] || null,
      items: list,
      error: null,
    };
  }

  const [movedItem] = list.splice(from, 1);
  list.splice(to, 0, movedItem);

  return {
    ok: true,
    noop: false,
    movedItem,
    items: list,
    error: null,
  };
};

export const moveItineraryItem = ({
  itinerary,
  sourceDay,
  destinationDay,
  sourceIndex,
  destinationIndex,
} = {}) => {
  const safeItinerary = itinerary && typeof itinerary === 'object'
    ? itinerary
    : {};
  const fromDay = String(sourceDay || '');
  const toDay = String(destinationDay || '');
  const fromIndex = Number(sourceIndex);
  const toIndex = Number(destinationIndex);

  if (!fromDay || !toDay
    || (safeItinerary[fromDay] != null && !Array.isArray(safeItinerary[fromDay]))
    || (safeItinerary[toDay] != null && !Array.isArray(safeItinerary[toDay]))) {
    return {
      ok: false,
      noop: false,
      error: 'INVALID_DAY',
      nextItinerary: safeItinerary,
      affectedDays: [],
      movedItem: null,
    };
  }

  const sourceItems = [...(safeItinerary[fromDay] || [])];
  const sameDay = fromDay === toDay;
  const destinationItems = sameDay
    ? sourceItems
    : [...(safeItinerary[toDay] || [])];

  const destinationUpperBound = sameDay
    ? sourceItems.length - 1
    : destinationItems.length;

  if (
    !Number.isInteger(fromIndex)
    || !Number.isInteger(toIndex)
    || fromIndex < 0
    || fromIndex >= sourceItems.length
    || toIndex < 0
    || toIndex > destinationUpperBound
  ) {
    return {
      ok: false,
      noop: false,
      error: 'INVALID_INDEX',
      nextItinerary: safeItinerary,
      affectedDays: [],
      movedItem: null,
    };
  }

  if (sameDay && fromIndex === toIndex) {
    return {
      ok: true,
      noop: true,
      error: null,
      nextItinerary: safeItinerary,
      affectedDays: [],
      movedItem: sourceItems[fromIndex] || null,
    };
  }

  // Keep every time (including an empty one) attached to its stop.
  const [movedItem] = sourceItems.splice(fromIndex, 1);
  destinationItems.splice(toIndex, 0, movedItem);

  return {
    ok: true,
    noop: false,
    error: null,
    nextItinerary: { ...safeItinerary, [fromDay]: sourceItems, [toDay]: destinationItems },
    affectedDays: sameDay ? [fromDay] : [fromDay, toDay],
    movedItem,
  };
};
