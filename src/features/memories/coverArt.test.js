import { describe, expect, it } from 'vitest';
import { COVER_ART_IDS } from '../../../functions/src/coverArtIds.js';
import { coverArt, matchCoverArt } from './coverArt.js';
import { centerCrop, coverPhoto, cropStyle, panCrop, prepareCover } from './coverPhoto.js';

const match = (memory) => matchCoverArt([{ memories: [{ roomId: 'abc', ...memory }] }]).get('abc').id;

describe('personal cover illustration selection', () => {
  it('has 24 distinct named local prints matching the server catalog', () => {
    expect(coverArt.map((entry) => entry.id)).toEqual(COVER_ART_IDS);
    expect(new Set(coverArt.map((entry) => entry.url)).size).toBe(24);
    for (const art of coverArt) expect(art.url).toBeTruthy();
  });

  it('uses destination, date and type of travel independently', () => {
    expect(match({ destination: '沖繩' })).toBe('coral');
    expect(match({ destination: '富士山' })).toBe('fuji');
    expect(match({ title: '週末露營' })).toBe('camp');
    expect(match({ destination: '北海道', startDate: '2026-02-12' })).toBe('snow');
    expect(match({ destination: '北海道', startDate: '2026-04-12' })).toBe('garden');
    expect(match({ cities: { x: { city: '京都' } }, startDate: '2026-04-12' })).toBe('sakura');
    expect(match({ destination: '臺東', title: '熱氣球之旅' })).toBe('balloon');
    expect(match({ visits: { x: { name: '漁港', status: 'visited' } } })).toBe('harbor');
  });

  it('avoids neighbors across years, including the next pinned print, without changing it', () => {
    const memories = Array.from({ length: 30 }, (_, i) => ({ roomId: `r${i}`, destination: '沖繩' }));
    const groups = [{ memories: memories.slice(0, 5) }, { memories: memories.slice(5) }];
    const pinned = { r1: { kind: 'art', artId: 'coral' } };
    const picks = matchCoverArt(groups, pinned);
    const ids = memories.map(({ roomId }) => pinned[roomId]?.artId || picks.get(roomId).id);
    expect(picks).toEqual(matchCoverArt(groups, pinned));
    expect(ids[1]).toBe('coral');
    for (let i = 0; i <= ids.length - 5; i++) expect(new Set(ids.slice(i, i + 5)).size).toBe(5);
  });
});

describe('private cover crop', () => {
  it('allows only photos inside the current account and trip and respects explicit art', () => {
    const photo = { storagePath: 'travelMemories/alice/room/op/a', contentType: 'image/jpeg' };
    const summary = { coverPhoto: photo };
    expect(coverPhoto({ kind: 'auto' }, summary, 'alice', 'room')).toBe(photo);
    expect(coverPhoto({ kind: 'art' }, summary, 'alice', 'room')).toBeNull();
    expect(coverPhoto({ kind: 'archive', photo }, summary, 'bob', 'room')).toBeNull();
    expect(coverPhoto({ kind: 'upload', photo }, summary, 'alice', 'other')).toBeNull();
  });

  it('pans only where the photo has pixels and clamps at both edges', () => {
    expect(panCrop(centerCrop, 200, 200, 2, 60, 150)).toEqual({ x: 20, y: 50, zoom: 1 });
    const crop = panCrop({ ...centerCrop, zoom: 2 }, 240, 180, .5, -900, 900);
    expect(crop).toEqual({ x: 100, y: 0, zoom: 2 });
    expect(cropStyle(crop)).toEqual({ objectPosition: '100% 0%', transformOrigin: '100% 0%', transform: 'scale(2)' });
  });

  it('rejects unsupported and oversize inputs before decoding', async () => {
    await expect(prepareCover({ type: '', name: 'broken.txt', size: 15 })).rejects.toThrow('JPG');
    await expect(prepareCover({ type: 'image/svg+xml', name: 'test.png', size: 15 })).rejects.toThrow('JPG');
    await expect(prepareCover({ type: 'image/png', size: 25 * 1024 * 1024 })).rejects.toThrow('20 MB');
  });
});
