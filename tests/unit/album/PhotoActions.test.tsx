import { render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import '@/i18n';
import type { AlbumPhoto } from '@/features/album/api';

const navigate = vi.fn();
vi.mock('react-router-dom', () => ({ useNavigate: () => navigate }));
vi.mock('@/features/auth/SessionContext', () => ({ useMe: () => ({ id: 'me', familyId: 'fam' }) }));
const toastError = vi.fn();
vi.mock('@/components/feedback/Toaster', () => ({ useToast: () => ({ error: toastError, notice: vi.fn() }) }));
const file = new File(['x'], 'familyhub-2026-12-07-p1.jpg', { type: 'image/jpeg' });
const downloadAlbumPhoto = vi.fn(async () => file);
vi.mock('@/features/album/api', () => ({ downloadAlbumPhoto: () => downloadAlbumPhoto() }));
const sendAlbumPhotoToChat = vi.fn();
vi.mock('@/features/chat/photos', () => ({ sendAlbumPhotoToChat: (a: unknown) => sendAlbumPhotoToChat(a) }));
const stageChatPhotos = vi.fn();
vi.mock('@/features/chat/stagedPhotos', () => ({ stageChatPhotos: (f: File[]) => stageChatPhotos(f) }));
const shareOrDownload = vi.fn(async (_file: File, _opts?: unknown) => 'downloaded');
let canShare = false;
vi.mock('@/features/album/share', () => ({
  canShareFiles: () => canShare,
  shareOrDownload: (f: File, o: unknown) => shareOrDownload(f, o),
}));

const { PhotoActions } = await import('@/features/album/PhotoActions');

const photo: AlbumPhoto = {
  id: 'p1',
  family_id: 'fam',
  uploaded_by: 'me',
  path: 'fam/me/p1.jpg',
  thumb_path: 'fam/me/p1_thumb.jpg',
  caption: null,
  width: 800,
  height: 600,
  created_at: '2026-12-07T03:00:00Z',
  folder_id: null,
};

describe('album photo actions (DEC-47)', () => {
  beforeEach(() => {
    vi.clearAllMocks();
    canShare = false;
  });

  it('the uploader can edit and delete; everyone can reply, forward and download', () => {
    const { rerender } = render(<PhotoActions photo={photo} mine onEdit={vi.fn()} onDelete={vi.fn()} />);
    for (const name of ['Reply in chat', 'Forward to chat', 'Download', 'Edit', 'Delete'])
      expect(screen.getByRole('button', { name })).toBeInTheDocument();
    expect(screen.queryByRole('button', { name: 'Share' })).not.toBeInTheDocument();
    rerender(<PhotoActions photo={photo} mine={false} onEdit={vi.fn()} onDelete={vi.fn()} />);
    expect(screen.queryByRole('button', { name: 'Edit' })).not.toBeInTheDocument();
    expect(screen.queryByRole('button', { name: 'Delete' })).not.toBeInTheDocument();
    expect(screen.getByRole('button', { name: 'Forward to chat' })).toBeInTheDocument();
  });

  it('shows Share where the browser can share files', () => {
    canShare = true;
    render(<PhotoActions photo={photo} mine={false} onEdit={vi.fn()} onDelete={vi.fn()} />);
    expect(screen.getByRole('button', { name: 'Share' })).toBeInTheDocument();
  });

  it('Reply in chat puts the photo in the chat box on Home', async () => {
    render(<PhotoActions photo={photo} mine={false} onEdit={vi.fn()} onDelete={vi.fn()} />);
    await userEvent.click(screen.getByRole('button', { name: 'Reply in chat' }));
    expect(stageChatPhotos).toHaveBeenCalledWith([file]);
    expect(navigate).toHaveBeenCalledWith('/');
  });

  it('Forward to chat posts it and says so on screen', async () => {
    render(<PhotoActions photo={photo} mine={false} onEdit={vi.fn()} onDelete={vi.fn()} />);
    await userEvent.click(screen.getByRole('button', { name: 'Forward to chat' }));
    expect(sendAlbumPhotoToChat).toHaveBeenCalledWith({ photo, familyId: 'fam', userId: 'me' });
    expect(await screen.findByRole('status')).toHaveTextContent('Sent to the family chat.');
  });

  it('a failed forward says why', async () => {
    sendAlbumPhotoToChat.mockRejectedValueOnce(new Error('boom'));
    render(<PhotoActions photo={photo} mine={false} onEdit={vi.fn()} onDelete={vi.fn()} />);
    await userEvent.click(screen.getByRole('button', { name: 'Forward to chat' }));
    expect(toastError).toHaveBeenCalled();
  });

  it('Download saves the file; Edit and Delete hand back to the viewer', async () => {
    const onEdit = vi.fn();
    const onDelete = vi.fn();
    render(<PhotoActions photo={photo} mine onEdit={onEdit} onDelete={onDelete} />);
    await userEvent.click(screen.getByRole('button', { name: 'Download' }));
    expect(shareOrDownload).toHaveBeenCalledWith(file, { download: true });
    await userEvent.click(screen.getByRole('button', { name: 'Edit' }));
    await userEvent.click(screen.getByRole('button', { name: 'Delete' }));
    expect(onEdit).toHaveBeenCalled();
    expect(onDelete).toHaveBeenCalled();
  });
});
