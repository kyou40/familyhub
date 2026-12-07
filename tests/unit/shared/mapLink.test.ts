import { describe, expect, it, vi } from 'vitest';
import {
  addressFromMapsUrl,
  coordsFromMapsUrl,
  isMapsUrl,
  looksLikeMapsLink,
  nameFromMapsUrl,
  parseShareText,
  placeCardFromText,
  resolveMapsLink,
} from '@shared/mapLink';

// DEC-46: a place shared from Google Maps is pasted into Add place.
const SWIG = 'SWIG (Steakhouse & Cellar @ Megah)';
const SWIG_ADDRESS = '3A, Jalan SS 24/11, Taman Megah, 47301 Petaling Jaya, Selangor';
const LONG =
  "https://www.google.com/maps/place/Jay's+Kitchen/@3.1345361,101.6184659,17z/data=!3m1!4b1!4m6!3m5!1s0x31cc4982822b7cdb:0x2e53c3ec0dd5c4f3!8m2!3d3.1345307!4d101.6210408!16s%2Fg%2F11w25hhnv8?entry=tts";

describe('parseShareText (DEC-46)', () => {
  it('reads the name, the address and the link from a share on separate lines', () => {
    expect(parseShareText(`${SWIG}\n${SWIG_ADDRESS}\nhttps://maps.app.goo.gl/Ab12Cd34?g_st=ic`)).toEqual({
      name: SWIG,
      address: SWIG_ADDRESS,
      url: 'https://maps.app.goo.gl/Ab12Cd34?g_st=ic',
    });
  });
  it('reads a share with the name and address joined by a dot', () => {
    expect(parseShareText(`${SWIG} · ${SWIG_ADDRESS} https://maps.app.goo.gl/Ab12Cd34`)).toEqual({
      name: SWIG,
      address: SWIG_ADDRESS,
      url: 'https://maps.app.goo.gl/Ab12Cd34',
    });
  });
  it('reads a share pasted into a one-line box, its lines joined by a dot', () => {
    expect(parseShareText(`${SWIG} · ${SWIG_ADDRESS} · https://maps.app.goo.gl/Ab12Cd34`)).toEqual({
      name: SWIG,
      address: SWIG_ADDRESS,
      url: 'https://maps.app.goo.gl/Ab12Cd34',
    });
  });
  it('reads a link alone', () => {
    expect(parseShareText('  https://maps.app.goo.gl/Ab12Cd34 ')).toEqual({ name: null, address: null, url: 'https://maps.app.goo.gl/Ab12Cd34' });
  });
  it('joins an address that runs over several lines', () => {
    expect(parseShareText(`${SWIG}\n3A, Jalan SS 24/11\nTaman Megah\nhttps://maps.app.goo.gl/x`).address).toBe('3A, Jalan SS 24/11, Taman Megah');
  });
  it('finds no link in plain words or in a link to another site', () => {
    expect(parseShareText('Suria KLCC').url).toBeNull();
    expect(parseShareText('SWIG https://evil.example/maps/place/x').url).toBeNull();
  });
});

describe('isMapsUrl (DEC-46: only Google Maps links are followed)', () => {
  it.each([
    'https://maps.app.goo.gl/Ab12Cd34',
    'https://goo.gl/maps/Ab12Cd34',
    'https://www.google.com/maps/place/X/@3.1,101.6,17z',
    'https://google.com.my/maps/place/X',
    'https://maps.google.com/?q=SWIG',
  ])('accepts %s', (u) => expect(isMapsUrl(u)).toBe(true));
  it.each([
    'http://maps.app.goo.gl/Ab12Cd34',
    'https://maps.app.goo.gl.evil.example/x',
    'https://evil.example/maps/place/X',
    'https://www.google.com/search?q=x',
    'https://goo.gl/abc',
    'https://user@maps.app.goo.gl/x',
    'not a url',
  ])('refuses %s', (u) => expect(isMapsUrl(u)).toBe(false));
});

describe('coordsFromMapsUrl and nameFromMapsUrl (DEC-46)', () => {
  it("takes the place's own point over the map's centre", () => {
    expect(coordsFromMapsUrl(LONG)).toEqual({ lat: 3.1345307, lng: 101.6210408 });
  });
  it('falls back to the map centre, then to a q= point', () => {
    expect(coordsFromMapsUrl('https://www.google.com/maps/@3.15,101.59,15z')).toEqual({ lat: 3.15, lng: 101.59 });
    expect(coordsFromMapsUrl('https://maps.google.com/?q=3.1,101.6')).toEqual({ lat: 3.1, lng: 101.6 });
  });
  it('finds no point in a link without one, or one off the globe', () => {
    expect(coordsFromMapsUrl('https://maps.google.com/?q=SWIG+Megah&ftid=0x1:0x2')).toBeNull();
    expect(coordsFromMapsUrl('https://www.google.com/maps/@95,200,15z')).toBeNull();
  });
  it('reads the name from the link', () => {
    expect(nameFromMapsUrl(LONG)).toBe("Jay's Kitchen");
    expect(nameFromMapsUrl('https://www.google.com/maps/place/Good+Deed+%E6%9F%BF%E5%AD%90%E5%B7%B7/@3.1,101.5,17z')).toBe('Good Deed 柿子巷');
    expect(nameFromMapsUrl('https://maps.google.com/?q=SWIG+Megah&ftid=0x1:0x2')).toBe('SWIG Megah');
    expect(nameFromMapsUrl('https://maps.google.com/?q=3.1,101.6')).toBeNull();
  });
});

describe('resolveMapsLink (DEC-46)', () => {
  const redirect = (to: string) => new Response(null, { status: 302, headers: { location: to } });

  it('follows a short link to the place and reads its point and name', async () => {
    const fetchFn = vi.fn().mockResolvedValueOnce(redirect(LONG));
    await expect(resolveMapsLink('https://maps.app.goo.gl/Ab12Cd34', fetchFn)).resolves.toEqual({
      lat: 3.1345307,
      lng: 101.6210408,
      name: "Jay's Kitchen",
      address: null,
    });
    expect(fetchFn).toHaveBeenCalledWith('https://maps.app.goo.gl/Ab12Cd34', expect.objectContaining({ redirect: 'manual' }));
  });
  it('reads a long link without fetching anything', async () => {
    const fetchFn = vi.fn();
    expect(await resolveMapsLink(LONG, fetchFn)).toMatchObject({ lat: 3.1345307 });
    expect(fetchFn).not.toHaveBeenCalled();
  });
  it('stops at a redirect away from Google Maps', async () => {
    const fetchFn = vi.fn().mockResolvedValueOnce(redirect('https://evil.example/maps/place/X/@1,2,3z'));
    expect(await resolveMapsLink('https://maps.app.goo.gl/Ab12Cd34', fetchFn)).toBeNull();
    expect(fetchFn).toHaveBeenCalledTimes(1);
  });
  it('gives up after a few hops', async () => {
    const fetchFn = vi.fn().mockImplementation(async () => redirect('https://maps.app.goo.gl/again'));
    expect(await resolveMapsLink('https://maps.app.goo.gl/Ab12Cd34', fetchFn)).toBeNull();
    expect(fetchFn.mock.calls.length).toBeLessThanOrEqual(4);
  });
  it('keeps the name when the place has no point', async () => {
    const fetchFn = vi.fn().mockResolvedValueOnce(redirect('https://maps.google.com/?q=SWIG+Megah&ftid=0x1:0x2'));
    expect(await resolveMapsLink('https://maps.app.goo.gl/Ab12Cd34', fetchFn)).toEqual({ lat: null, lng: null, name: 'SWIG Megah', address: null });
  });
  it('refuses a link that is not Google Maps', async () => {
    const fetchFn = vi.fn();
    expect(await resolveMapsLink('https://evil.example/x', fetchFn)).toBeNull();
    expect(fetchFn).not.toHaveBeenCalled();
  });
});

// An iPhone share (?g_st=ic) leads to ?q=<name>, <address>&ftid=… with no point (DEC-46).
const IPHONE =
  'https://maps.google.com/?q=SWIG+(Steakhouse+%26+Cellar+@+Megah),+3A,+Jalan+SS+24/11,+Taman+Megah,+47301+Petaling+Jaya,+Selangor&ftid=0x31cc4fac66bf0bff:0x38f4ede0a4418c0&entry=gps&g_st=ic';

describe('a link that names the place and its address (DEC-46)', () => {
  it('reads the name and the address apart', () => {
    expect(nameFromMapsUrl(IPHONE)).toBe(SWIG);
    expect(addressFromMapsUrl(IPHONE)).toBe(SWIG_ADDRESS);
  });
  it('has no address when the link names only the place', () => {
    expect(addressFromMapsUrl('https://maps.google.com/?q=SWIG+Megah')).toBeNull();
    expect(addressFromMapsUrl(LONG)).toBeNull();
  });
  it('follows a short iPhone link to the name and the address', async () => {
    const fetchFn = vi.fn().mockResolvedValueOnce(new Response(null, { status: 302, headers: { location: IPHONE } }));
    expect(await resolveMapsLink('https://maps.app.goo.gl/4PqguHnHkcBa8reC9?g_st=ic', fetchFn)).toEqual({
      lat: null,
      lng: null,
      name: SWIG,
      address: SWIG_ADDRESS,
    });
  });
});

describe('looksLikeMapsLink (DEC-46: an AI place card named by its link)', () => {
  it.each(['maps.app.goo.gl/4PqguHnHkcBa8reC9', 'https://maps.app.goo.gl/4PqguHnHkcBa8reC9?g_st=ic', 'www.google.com/maps/place/SWIG'])(
    '%s is a link',
    (t) => expect(looksLikeMapsLink(t)).toBe(true),
  );
  it.each(['SWIG', 'SWIG maps.app.goo.gl/x', 'evil.example/maps'])('%s is not', (t) => expect(looksLikeMapsLink(t)).toBe(false));
});

// DEC-54: a Google Maps link in the chat always gets a place card, read from the link
// itself, not left to the AI.
describe('placeCardFromText (DEC-54)', () => {
  const redirectTo = (to: string) => vi.fn().mockResolvedValueOnce(new Response(null, { status: 302, headers: { location: to } }));
  it('makes a card from a short link, with the name and address it leads to', async () => {
    expect(await placeCardFromText('https://maps.app.goo.gl/4PqguHnHkcBa8reC9?g_st=ic', redirectTo(IPHONE))).toEqual({
      title: SWIG,
      address: SWIG_ADDRESS,
      link: 'https://maps.app.goo.gl/4PqguHnHkcBa8reC9?g_st=ic',
    });
  });
  it('keeps the name and address written in a share', async () => {
    expect(await placeCardFromText(`${SWIG}\n${SWIG_ADDRESS}\nhttps://maps.app.goo.gl/Ab12Cd34`, redirectTo(LONG))).toEqual({
      title: SWIG,
      address: SWIG_ADDRESS,
      link: 'https://maps.app.goo.gl/Ab12Cd34',
    });
  });
  it('still makes a card when the link cannot be followed', async () => {
    const fetchFn = vi.fn().mockRejectedValue(new Error('offline'));
    expect(await placeCardFromText('https://maps.app.goo.gl/jqvHMJhvKdYgY7qn8', fetchFn)).toEqual({
      title: 'maps.app.goo.gl/jqvHMJhvKdYgY7qn8',
      address: null,
      link: 'https://maps.app.goo.gl/jqvHMJhvKdYgY7qn8',
    });
  });
  it('makes no card without a Google Maps link', async () => {
    const fetchFn = vi.fn();
    expect(await placeCardFromText('Dinner at SWIG tonight?', fetchFn)).toBeNull();
    expect(await placeCardFromText('see https://evil.example/maps/place/x', fetchFn)).toBeNull();
    expect(fetchFn).not.toHaveBeenCalled();
  });
});
