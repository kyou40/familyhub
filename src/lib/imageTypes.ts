// Which pictures the file pickers offer (DEC-41). Kept apart from the photo code so the
// chat composer on the first screen can use it without loading that code.

/** Every image, plus HEIC/HEIF where the system has no type for them (Windows, Android). */
export const IMAGE_ACCEPT = 'image/*,.heic,.heif';

/** An iPhone photo: by its type, or by its name when the system gives it no type. */
export const isHeicFile = (f: File) =>
  /^image\/hei[cf](-sequence)?$/i.test(f.type) || (f.type === '' && /\.hei[cf]$/i.test(f.name));
