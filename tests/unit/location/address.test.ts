import { describe, expect, it } from 'vitest';
import { mapsLink, simplestAddress } from '@/features/location/address';

describe('one-line address (DEC-23)', () => {
  it('gives the street and the town', () => {
    expect(simplestAddress({ road: 'Jalan Ampang', suburb: 'Kampung Baru', city: 'Kuala Lumpur' }, 3.15, 101.7)).toBe(
      'Jalan Ampang, Kampung Baru',
    );
    expect(simplestAddress({ road: 'Jalan SS 2/24', city: 'Petaling Jaya' }, 3.1, 101.6)).toBe('Jalan SS 2/24, Petaling Jaya');
  });

  it('prefers a named place such as a shop or school', () => {
    expect(simplestAddress({ amenity: 'SK Bangsar', road: 'Jalan Bangsar', city: 'Kuala Lumpur' }, 3.1, 101.6)).toBe(
      'SK Bangsar, Kuala Lumpur',
    );
  });

  it('falls back to rounded coordinates when nothing is known', () => {
    expect(simplestAddress(null, 3.157912, 101.711634)).toBe('3.1579, 101.7116');
    expect(simplestAddress({}, 3.157912, 101.711634)).toBe('3.1579, 101.7116');
  });

  it('never repeats a part', () => {
    expect(simplestAddress({ town: 'Ipoh', city: 'Ipoh' }, 4.6, 101.1)).toBe('Ipoh');
  });

  it('links to the maps app', () => {
    expect(mapsLink(3.1579, 101.7116)).toBe('https://www.google.com/maps/search/?api=1&query=3.157900,101.711600');
  });
});
