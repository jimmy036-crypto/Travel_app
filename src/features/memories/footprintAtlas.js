import { isValidCoordinates } from '../../helpers.js';
import { buildFootprints } from './journalModel.js';

export const ATLAS_PAGE_SIZE = 20;
const compare = new Intl.Collator('zh-Hant', { numeric: true }).compare;
const normalize = (text) => String(text ?? '').normalize('NFKC').trim().toLocaleLowerCase().replace(/[／/]/g, '-');
const byDate = (a, b) => b.latest.localeCompare(a.latest) || compare(a.label, b.label) || compare(a.key, b.key);

export function buildFootprintAtlas(memories) {
  const cities = buildFootprints(memories).filter((city) => !city.unassigned).map((city) => ({
    ...city, kind: 'city', key: city.id, label: city.city, dates: [], latest: '', places: [],
  }));
  const byCity = new Map(cities.map((city) => [city.id, city]));
  const byVisit = new Map();
  const places = [];
  const unassigned = [];
  for (const [roomId, memory] of Object.entries(memories)) {
    if (!memory) continue;
    for (const [visitId, visit] of Object.entries(memory.visits || {})) {
      if (visit?.status !== 'visited') continue;
      const city = byCity.get(visit.cityId);
      const key = JSON.stringify([roomId, visitId]);
      const latest = visit.date || memory.startDate || '';
      const name = visit.name || '未命名地點';
      const place = { ...visit, roomId, visitId, key, kind: 'place', label: name, name, latest,
        city: city?.city || visit.city || '', country: city?.country || visit.country || '', tripTitle: memory.title || roomId };
      place.search = normalize([name, place.city, place.country, place.tripTitle, latest, memory.startDate, memory.endDate].join(' '));
      places.push(place);
      byVisit.set(key, place);
      if (city) city.places.push(place);
      else unassigned.push(place);
    }
  }
  for (const city of cities) {
    city.places.sort(byDate);
    const tripDates = city.tripIds.map((roomId) => memories[roomId]?.startDate).filter(Boolean);
    city.dates = [...new Set([...tripDates, ...city.places.map((place) => place.latest).filter(Boolean)])].sort().reverse();
    city.latest = city.dates[0] || '';
    city.search = normalize([city.city, city.country, ...city.years, ...city.dates, ...city.tripIds.map((id) => memories[id]?.title)].join(' '));
  }
  return { cities: cities.sort(byDate), places: places.sort(byDate), unassigned: unassigned.sort(byDate), byCity, byVisit };
}

export function atlasResults(atlas, city, mode, query) {
  const terms = normalize(query).split(/\s+/).filter(Boolean);
  const filter = (items) => terms.length ? items.filter((item) => terms.every((term) => item.search.includes(term))) : items;
  if (city) return filter(city.places);
  if (mode === 'unsorted') return filter(atlas.unassigned);
  if (mode === 'cities' || mode === 'map') return filter(atlas.cities);
  if (mode === 'places') return filter(atlas.places);
  return terms.length ? [...filter(atlas.cities), ...filter(atlas.places)] : [];
}

export function atlasPage(items, requestedPage) {
  const count = Math.ceil(items.length / ATLAS_PAGE_SIZE);
  const page = Math.max(1, Math.min(count || 1, Math.trunc(Number(requestedPage)) || 1));
  return { page, count, total: items.length, items: items.slice((page - 1) * ATLAS_PAGE_SIZE, page * ATLAS_PAGE_SIZE) };
}

export function atlasCoordinates(item) {
  const lat = item.kind === 'city' ? item.cityLat : item.lat;
  const lng = item.kind === 'city' ? item.cityLng : item.lng;
  return isValidCoordinates(lat, lng) ? [Number(lat), Number(lng)] : null;
}

// Bucket neighbouring anchors in projected map pixels so labels remain legible at any zoom.
export function clusterAtlasPoints(points, project, spacing = 52) {
  const buckets = new Map();
  const clusters = [];
  for (const point of points) {
    const { x, y } = project(point.position);
    const col = Math.floor(x / spacing);
    const row = Math.floor(y / spacing);
    let nearby;
    for (let cx = col - 1; cx <= col + 1 && !nearby; cx++) {
      for (let cy = row - 1; cy <= row + 1 && !nearby; cy++) {
        nearby = buckets.get(cx + ',' + cy)?.find((cluster) => Math.hypot(cluster.x - x, cluster.y - y) < spacing);
      }
    }
    if (nearby) {
      nearby.points.push(point);
    } else {
      const cluster = { x, y, anchor: point, points: [point] };
      const cell = col + ',' + row;
      if (!buckets.has(cell)) buckets.set(cell, []);
      buckets.get(cell).push(cluster);
      clusters.push(cluster);
    }
  }
  return clusters;
}
