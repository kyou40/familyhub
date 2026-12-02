import { afterEach, describe, expect, it, vi } from 'vitest';
import { PLACE_ICONS, searchAddress } from '@/features/location/places';

vi.mock('@/lib/supabase', () => ({ supabase: {} }));

afterEach(() => vi.unstubAllGlobals());

describe('family places (DEC-25)', () => {
  it('searches only the typed words, in Malaysia, and keeps short labels', async () => {
    const fetchMock = vi.fn().mockResolvedValue({
      ok: true,
      json: async () => [{ display_name: 'Suria KLCC, Lorong Kuda, Kuala Lumpur City Centre, Kuala Lumpur, 50088, Malaysia', lat: '3.158', lon: '101.712' }],
    });
    vi.stubGlobal('fetch', fetchMock);
    const hits = await searchAddress('Suria KLCC');
    const url = new URL(String(fetchMock.mock.calls[0]![0]));
    expect(url.host).toBe('nominatim.openstreetmap.org');
    expect(url.searchParams.get('q')).toBe('Suria KLCC');
    expect(url.searchParams.get('countrycodes')).toBe('my');
    expect(hits).toEqual([{ label: 'Suria KLCC, Lorong Kuda, Kuala Lumpur City Centre', lat: 3.158, lng: 101.712 }]);
  });
  it('returns no hits when the search service fails', async () => {
    vi.stubGlobal('fetch', vi.fn().mockResolvedValue({ ok: false }));
    expect(await searchAddress('x')).toEqual([]);
  });
  it('offers the same icons the database accepts', () => {
    expect(Object.keys(PLACE_ICONS)).toEqual(['pin', 'home', 'school', 'work', 'shop', 'food', 'health', 'heart']);
  });
});
