// DEC-47: send an album photo to another app (WhatsApp, Photos, email) with the
// browser's share sheet, or save it to the device where the browser cannot share files.

export type ShareResult = 'shared' | 'cancelled' | 'downloaded';

/** For example familyhub-2026-12-07-abcdef12.jpg: the day it was added and the photo. */
export function photoFileName(p: { id: string; created_at: string }): string {
  return `familyhub-${p.created_at.slice(0, 10)}-${p.id.slice(0, 8)}.jpg`;
}

export function canShareFiles(file?: File): boolean {
  const probe = file ?? new File([''], 'photo.jpg', { type: 'image/jpeg' });
  try {
    return typeof navigator.canShare === 'function' && navigator.canShare({ files: [probe] });
  } catch {
    return false;
  }
}

function download(file: File) {
  const url = URL.createObjectURL(file);
  const a = document.createElement('a');
  a.href = url;
  a.download = file.name;
  a.rel = 'noopener';
  document.body.append(a);
  a.click();
  a.remove();
  setTimeout(() => URL.revokeObjectURL(url), 10_000);
}

/** Shares the file, or downloads it (always when `download` is set). */
export async function shareOrDownload(file: File, opts: { download?: boolean } = {}): Promise<ShareResult> {
  if (!opts.download && canShareFiles(file)) {
    try {
      await navigator.share({ files: [file] });
      return 'shared';
    } catch (e) {
      if ((e as { name?: string }).name === 'AbortError') return 'cancelled';
    }
  }
  download(file);
  return 'downloaded';
}
