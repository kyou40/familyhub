import { render, screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import '@/i18n';
import { ToastProvider } from '@/components/feedback/Toaster';
import { FindDevicesSection } from '@/features/find/FindDevicesSection';
import { deviceKind } from '@/features/notifications/push';

const setFindable = vi.fn().mockResolvedValue(undefined);
const renameDevice = vi.fn().mockResolvedValue(undefined);
const requestFind = vi.fn().mockResolvedValue(undefined);

const findable = [
  { id: 'p1', user_id: 'me', label: 'Chrome on Android', kind: 'phone', last_lat: null, last_lng: null, last_accuracy_m: null, last_seen_at: null },
  { id: 'l1', user_id: 'me', label: 'Edge on Windows', kind: 'computer', last_lat: null, last_lng: null, last_accuracy_m: null, last_seen_at: null },
  { id: 'd1', user_id: 'dad', label: 'iPhone', kind: 'phone', last_lat: null, last_lng: null, last_accuracy_m: null, last_seen_at: null },
];
const myDevices = [
  { id: 'p1', endpoint: 'https://push/p1', label: 'Chrome on Android', created_at: '', last_used_at: null, findable: true, kind: 'phone' },
  { id: 'l1', endpoint: 'https://push/l1', label: 'Edge on Windows', created_at: '', last_used_at: null, findable: true, kind: 'computer' },
  { id: 't1', endpoint: 'https://push/t1', label: 'Safari on iPhone or iPad', created_at: '', last_used_at: null, findable: false, kind: 'tablet' },
];

vi.mock('@/features/find/api', () => ({
  useFindableDevices: () => ({ data: findable }),
  useRecentFinds: () => ({ data: [] }),
  useMemberEmails: () => ({ data: [{ user_id: 'me', email: 'me@gmail.com' }, { user_id: 'dad', email: 'dad@gmail.com' }] }),
  setFindable: (...a: unknown[]) => setFindable(...a),
  renameDevice: (...a: unknown[]) => renameDevice(...a),
  requestFind: (...a: unknown[]) => requestFind(...a),
  reportLocation: vi.fn(),
}));
vi.mock('@/features/notifications/api', () => ({ listDevices: () => Promise.resolve(myDevices) }));
const removeDevice = vi.fn().mockResolvedValue(undefined);
vi.mock('@/features/notifications/push', async (orig) => ({
  ...(await orig<typeof import('@/features/notifications/push')>()),
  currentEndpoint: () => Promise.resolve('https://push/l1'),
  removeDevice: (...a: unknown[]) => removeDevice(...a),
}));
vi.mock('@/features/auth/SessionContext', () => ({ useMe: () => ({ id: 'me', timeZone: 'Asia/Kuala_Lumpur' }) }));
vi.mock('@/features/location/address', () => ({ mapsLink: () => '#', reverseGeocode: () => Promise.resolve(null) }));

function renderIt() {
  const qc = new QueryClient({ defaultOptions: { queries: { retry: false } } });
  return render(
    <QueryClientProvider client={qc}>
      <ToastProvider>
        <FindDevicesSection names={{ dad: 'Dad' }} />
      </ToastProvider>
    </QueryClientProvider>,
  );
}

describe('Find my device: several devices and a filter (DEC-32)', () => {
  beforeEach(() => {
    setFindable.mockClear();
    renameDevice.mockClear();
  });

  it('lists every device of one account, marking this one', async () => {
    renderIt();
    const mine = await screen.findByRole('list', { name: 'My devices' });
    expect(within(mine).getByText('Chrome on Android')).toBeInTheDocument();
    expect(within(mine).getByText('Edge on Windows')).toBeInTheDocument();
    expect(await within(mine).findByText('This device')).toBeInTheDocument();
    expect(screen.queryByRole('button', { name: 'Register this device' })).not.toBeInTheDocument();
  });

  it('filters to my devices or to others', async () => {
    const user = userEvent.setup();
    renderIt();
    await screen.findByText('Edge on Windows');
    expect(screen.getByRole('button', { name: /All\s*3/ })).toHaveAttribute('aria-pressed', 'true');

    await user.click(screen.getByRole('button', { name: /My devices\s*2/ }));
    expect(screen.queryByText('dad@gmail.com')).not.toBeInTheDocument();
    expect(screen.getByText('Edge on Windows')).toBeInTheDocument();
    expect(screen.queryByLabelText('Search by email or name')).not.toBeInTheDocument();

    await user.click(screen.getByRole('button', { name: /Others\s*1/ }));
    expect(screen.getByText('dad@gmail.com')).toBeInTheDocument();
    expect(screen.queryByText('Edge on Windows')).not.toBeInTheDocument();
  });

  it('lets me rename, stop, or switch on my other devices from here', async () => {
    const user = userEvent.setup();
    renderIt();
    await user.click(await screen.findByRole('button', { name: 'Rename Edge on Windows' }));
    const name = screen.getByLabelText('Device name');
    await user.clear(name);
    await user.type(name, 'Work laptop');
    await user.click(screen.getByRole('button', { name: 'Save' }));
    await waitFor(() => expect(renameDevice).toHaveBeenCalledWith('l1', 'Work laptop'));

    await user.click(screen.getByRole('button', { name: 'Stop finding Chrome on Android' }));
    await waitFor(() => expect(setFindable).toHaveBeenCalledWith('https://push/p1', false));

    await user.click(screen.getByRole('button', { name: 'Let family find Safari on iPhone or iPad' }));
    await waitFor(() => expect(setFindable).toHaveBeenCalledWith('https://push/t1', true));
  });

  it('removes one of my devices, findable or not, after asking (DEC-63)', async () => {
    const user = userEvent.setup();
    renderIt();
    await user.click(await screen.findByRole('button', { name: 'Remove Chrome on Android' }));
    const dialog = screen.getByRole('dialog');
    expect(within(dialog).getByText(/Remove Chrome on Android\?/)).toBeInTheDocument();
    expect(removeDevice).not.toHaveBeenCalled();
    await user.click(within(dialog).getByRole('button', { name: 'Remove' }));
    await waitFor(() => expect(removeDevice).toHaveBeenCalledWith('https://push/p1'));

    await user.click(screen.getByRole('button', { name: 'Remove Safari on iPhone or iPad' }));
    await user.click(within(screen.getByRole('dialog')).getByRole('button', { name: 'Remove' }));
    await waitFor(() => expect(removeDevice).toHaveBeenCalledWith('https://push/t1'));
  });

  it("offers no rename or stop on someone else's device", async () => {
    renderIt();
    await screen.findByText('iPhone');
    expect(screen.getByRole('button', { name: 'Make Dad’s iPhone ring' })).toBeInTheDocument();
    expect(screen.queryByRole('button', { name: 'Rename iPhone' })).not.toBeInTheDocument();
    expect(screen.queryByRole('button', { name: 'Remove iPhone' })).not.toBeInTheDocument();
    expect(screen.getByText(/sign in as me@gmail.com/)).toBeInTheDocument();
  });
});

describe('deviceKind (DEC-32)', () => {
  it.each([
    ['Mozilla/5.0 (Linux; Android 14; Pixel 8) AppleWebKit/537.36 Chrome/120 Mobile Safari/537.36', 0, 'phone'],
    ['Mozilla/5.0 (iPhone; CPU iPhone OS 17_0 like Mac OS X) Safari/604.1', 5, 'phone'],
    ['Mozilla/5.0 (Linux; Android 14; SM-X710) AppleWebKit/537.36 Chrome/120 Safari/537.36', 5, 'tablet'],
    ['Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7) Safari/605.1.15', 5, 'tablet'],
    ['Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7) Safari/605.1.15', 0, 'computer'],
    ['Mozilla/5.0 (Windows NT 10.0; Win64; x64) Chrome/120 Safari/537.36 Edg/120', 0, 'computer'],
    ['Mozilla/5.0 (X11; CrOS x86_64 14541.0.0) Chrome/120 Safari/537.36', 1, 'computer'],
  ])('%s → %s', (ua, touch, kind) => {
    expect(deviceKind(ua, touch as number)).toBe(kind);
  });
});
