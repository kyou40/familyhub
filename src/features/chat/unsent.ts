/**
 * Thrown by a photo or video send when some files did not go: the files to put back in
 * the tray, the caption when it was lost with them, and why (review I5, plan Focus 5).
 */
export class UnsentPhotos extends Error {
  constructor(
    readonly files: File[],
    readonly caption: string | null,
    readonly reason: unknown,
  ) {
    super('photos_not_sent');
  }
}
