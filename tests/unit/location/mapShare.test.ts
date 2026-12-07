import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

const invoke = vi.fn();
vi.mock('@/lib/supabase', () => ({ supabase: {} }));
vi.mock('@/lib/rpc', () => ({ invokeFunction: (...a: unknown[]) => invoke(...a), rpc: vi.fn() }));

import { placeFromShare } from '@/features/location/mapShare';

const SWIG = 'SWIG (Steakhouse & Cellar @ Megah)';
const ADDRESS = '3A, Jalan SS 24/11, Taman Megah, 47301 Petaling Jaya, Selangor';
const SHARE = `${SWIG}\n${ADDRESS}\nhttps://maps.app.goo.gl/Ab12Cd34`;

beforeEach(() => {
  invoke.mockReset();
});
afterEach(() => {
  vi.unstubAllGlobals();
});

describe('placeFromShare (DEC-46)', () => {
  it('is not a share without a Google Maps link', async () => {
    expect(await placeFromShare('SWIG Taman Megah')).toBeNull();
    expect(invoke).not.toHaveBeenCalled();
  });

  it('fills the name and the full address, and asks the server where a short link points', async () => {
    invoke.mockResolvedValue({ lat: 3.1, lng: 101.6, name: 'SWIG' });
    expect(await placeFromShare(SHARE)).toEqual({ name: SWIG, address: ADDRESS, lat: 3.1, lng: 101.6 });
    expect(invoke).toHaveBeenCalledWith('place-link', { url: 'https://maps.app.goo.gl/Ab12Cd34' });
  });

  it('reads a long link without asking the server, taking the name from it', async () => {
    const place = await placeFromShare('https://www.google.com/maps/place/SWIG/@3.0,101.0,17z/data=!3d3.11!4d101.61');
    expect(place).toEqual({ name: 'SWIG', address: null, lat: 3.11, lng: 101.61 });
    expect(invoke).not.toHaveBeenCalled();
  });

  it('looks the address up when the link cannot be followed', async () => {
    invoke.mockImplementation(async () => {
      throw new Error('offline');
    });
    const fetchMock = vi.fn().mockResolvedValue({ ok: true, json: async () => [{ display_name: 'Taman Megah', lat: '3.12', lon: '101.62' }] });
    vi.stubGlobal('fetch', fetchMock);
    expect(await placeFromShare(SHARE)).toEqual({ name: SWIG, address: ADDRESS, lat: 3.12, lng: 101.62 });
    expect(new URL(String(fetchMock.mock.calls[0]![0])).searchParams.get('q')).toBe(`${SWIG}, ${ADDRESS}`);
  });

  it('still gives the name and address when no point is found', async () => {
    invoke.mockResolvedValue({ lat: null, lng: null, name: null });
    vi.stubGlobal('fetch', vi.fn().mockResolvedValue({ ok: true, json: async () => [] }));
    expect(await placeFromShare(SHARE)).toEqual({ name: SWIG, address: ADDRESS, lat: null, lng: null });
  });

  it('looks up the address the link gives when only the link is pasted', async () => {
    invoke.mockResolvedValue({ lat: null, lng: null, name: SWIG, address: ADDRESS });
    const fetchMock = vi.fn().mockResolvedValue({ ok: true, json: async () => [{ display_name: 'Jalan SS 24/11', lat: '3.1147681', lon: '101.611712' }] });
    vi.stubGlobal('fetch', fetchMock);
    expect(await placeFromShare('https://maps.app.goo.gl/4PqguHnHkcBa8reC9?g_st=ic')).toEqual({ name: SWIG, address: ADDRESS, lat: 3.1147681, lng: 101.611712 });
    expect(new URL(String(fetchMock.mock.calls[0]![0])).searchParams.get('q')).toBe(`${SWIG}, ${ADDRESS}`);
  });
});
