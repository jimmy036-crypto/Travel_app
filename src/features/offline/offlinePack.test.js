import { afterEach, describe, expect, it, vi } from 'vitest';
import { canSaveOffline, loadTicketFile, openPackFile, readPack, savePack } from './offlinePack.js';

const ticket = {
  id: 'park', title: '遊樂園', ticketType: 'attachment', attachmentKind: 'image',
  storagePath: 'rooms/abc/tickets/park/code.png', dayId: 'Day 1', url: 'https://not-for-offline.test',
};

afterEach(() => vi.unstubAllGlobals());

describe('opt-in local travel packs', () => {
  it('only offers this trip’s own static protected attachments', () => {
    expect(canSaveOffline(ticket, 'abc')).toBe(true);
    expect(canSaveOffline(ticket, 'other')).toBe(false);
    for (const change of [{ id: 'wrong' }, { dynamicCode: true }, { requiresLogin: true }, { requiresNetwork: true },
      { ticketType: 'external-app' }, { storagePath: '' }, { storagePath: 'rooms/abc/tickets/park/more/code.png' }]) {
      expect(canSaveOffline({ ...ticket, ...change }, 'abc')).toBe(false);
    }
  });

  it('never downloads remote URLs from a ticket and does not persist URLs, storage paths or order numbers', async () => {
    const fetch = vi.fn().mockResolvedValue({ ok: true, blob: async () => ({
      type: 'image/png', size: 4, arrayBuffer: async () => new ArrayBuffer(4),
    }) });
    vi.stubGlobal('fetch', fetch);
    const repository = { readAttachment: vi.fn().mockResolvedValueOnce(ticket.url).mockResolvedValueOnce('blob:protected') };
    await expect(loadTicketFile(ticket, 'abc', repository)).rejects.toThrow('無法讀取');
    expect(fetch).not.toHaveBeenCalled();
    const file = await loadTicketFile({ ...ticket, orderNumber: 'secret' }, 'abc', repository);
    expect(fetch).toHaveBeenCalledWith('blob:protected');
    expect(file.bytes.byteLength).toBe(4);
    expect(file).not.toHaveProperty('url');
    expect(file).not.toHaveProperty('storagePath');
    expect(file).not.toHaveProperty('orderNumber');
  });

  it('reads full binary data across base64 chunk boundaries without FileReader or network access', () => {
    vi.stubGlobal('fetch', vi.fn());
    vi.stubGlobal('FileReader', vi.fn(() => { throw new Error('offline'); }));
    vi.stubGlobal('URL', { createObjectURL: vi.fn(() => 'blob:example') });
    const bytes = Uint8Array.from({ length: 50002 }, (_, index) => index % 256);
    const expected = btoa(Array.from(bytes, (byte) => String.fromCharCode(byte)).join(''));
    const image = openPackFile({ bytes: bytes.buffer, kind: 'image', type: 'image/png' });
    const pdf = openPackFile({ bytes: bytes.buffer, kind: 'pdf', type: 'application/pdf' });
    expect(image.url).toBe(`data:image/png;base64,${expected}`);
    expect(pdf.downloadUrl).toBe(`data:application/pdf;base64,${expected}`);
    expect(pdf.url).toBe('blob:example');
    expect(URL.createObjectURL).toHaveBeenCalledTimes(1);
    expect(fetch).not.toHaveBeenCalled();
    expect(FileReader).not.toHaveBeenCalled();
    expect(openPackFile({ kind: 'image', type: 'image/png', bytes: new ArrayBuffer(10 * 1024 * 1024 + 1) })).toBeNull();
  });

  it('rejects unsafe files and disallows anonymous access', async () => {
    const file = { kind: 'image', type: 'image/svg+xml', bytes: new ArrayBuffer(2) };
    expect(await openPackFile(file)).toBeNull();
    expect(await openPackFile({ ...file, kind: 'pdf', type: 'text/html' })).toBeNull();
    expect(await openPackFile({ ...file, bytes: new ArrayBuffer(0), type: 'image/png' })).toBeNull();
    const photo = await openPackFile({ ...file, type: 'image/png' });
    expect(photo.url).toBe('data:image/png;base64,AAA=');
    expect(await readPack('', 'abc')).toBeNull();
    expect(() => savePack('', 'abc', {})).toThrow('登入');
  });
});
