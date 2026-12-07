// DEC-47: "Reply in chat" from the album hands a photo to the chat box on Home, where
// the member writes a message to go with it. Taken once, by the next chat box to open.

let staged: File[] = [];

export function stageChatPhotos(files: File[]): void {
  staged = files.slice();
}

export function takeStagedPhotos(): File[] {
  const files = staged;
  staged = [];
  return files;
}
