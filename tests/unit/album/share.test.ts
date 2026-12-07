import { photoFileName, shareOrDownload } from '@/features/album/share';

const file = new File(['x'], 'familyhub-2026-12-07-abcdef12.jpg', { type: 'image/jpeg' });

describe('share or download an album photo (DEC-47)', () => {
  afterEach(() => {
    vi.unstubAllGlobals();
    vi.restoreAllMocks();
  });

  it('names the file after the app, the day it was added and the photo', () => {
    expect(photoFileName({ id: 'abcdef12-3456-7890-abcd-ef1234567890', created_at: '2026-12-07T03:00:00Z' })).toBe(
      'familyhub-2026-12-07-abcdef12.jpg',
    );
  });

  it('opens the share sheet where the browser can share files', async () => {
    const share = vi.fn().mockResolvedValue(undefined);
    vi.stubGlobal('navigator', { ...navigator, canShare: () => true, share });
    expect(await shareOrDownload(file)).toBe('shared');
    expect(share).toHaveBeenCalledWith({ files: [file] });
  });

  it('closing the share sheet is not an error and downloads nothing', async () => {
    const share = vi.fn().mockRejectedValue(Object.assign(new Error('closed'), { name: 'AbortError' }));
    vi.stubGlobal('navigator', { ...navigator, canShare: () => true, share });
    const click = vi.spyOn(HTMLAnchorElement.prototype, 'click').mockImplementation(() => {});
    expect(await shareOrDownload(file)).toBe('cancelled');
    expect(click).not.toHaveBeenCalled();
  });

  it('downloads the file where the browser cannot share files', async () => {
    vi.stubGlobal('navigator', { ...navigator, canShare: () => false, share: vi.fn() });
    const create = vi.fn(() => 'blob:photo');
    const revoke = vi.fn();
    vi.stubGlobal('URL', Object.assign(URL, { createObjectURL: create, revokeObjectURL: revoke }));
    const click = vi.spyOn(HTMLAnchorElement.prototype, 'click').mockImplementation(() => {});
    expect(await shareOrDownload(file, { download: true })).toBe('downloaded');
    const clicked = click.mock.contexts[0] as HTMLAnchorElement;
    expect(clicked.download).toBe('familyhub-2026-12-07-abcdef12.jpg');
    expect(clicked.href).toBe('blob:photo');
    expect(create).toHaveBeenCalledWith(file);
  });

  it('falls back to a download when sharing fails for another reason', async () => {
    vi.stubGlobal('navigator', { ...navigator, canShare: () => true, share: vi.fn().mockRejectedValue(new Error('no')) });
    vi.stubGlobal('URL', Object.assign(URL, { createObjectURL: vi.fn(() => 'blob:p'), revokeObjectURL: vi.fn() }));
    const click = vi.spyOn(HTMLAnchorElement.prototype, 'click').mockImplementation(() => {});
    expect(await shareOrDownload(file)).toBe('downloaded');
    expect(click).toHaveBeenCalled();
  });
});
