import { render, screen } from '@testing-library/react';
import { lazy, Suspense } from 'react';
import userEvent from '@testing-library/user-event';
import { Link, MemoryRouter, Route, Routes } from 'react-router-dom';
import '@/i18n';
import { AppErrorBoundary } from '@/components/feedback/AppErrorBoundary';

const reload = vi.fn(() => true);
vi.mock('@/lib/chunkReload', async (orig) => ({
  ...(await orig<typeof import('@/lib/chunkReload')>()),
  reloadForNewVersion: () => reload(),
}));

function Thrower({ error }: { error: Error }): never {
  throw error;
}

function app(error: Error) {
  return (
    <MemoryRouter initialEntries={['/dashboard']}>
      <Link to="/">Home link</Link>
      <AppErrorBoundary>
        <Routes>
          <Route path="/dashboard" element={<Thrower error={error} />} />
          <Route path="/" element={<p>Home page</p>} />
        </Routes>
      </AppErrorBoundary>
    </MemoryRouter>
  );
}

describe('AppErrorBoundary (DEC-40)', () => {
  beforeEach(() => {
    reload.mockClear();
    vi.spyOn(console, 'error').mockImplementation(() => undefined);
  });

  it('reloads once when a page file from an older release is gone, and shows Loading meanwhile', () => {
    render(app(new TypeError('Failed to fetch dynamically imported module: /assets/DashboardPage-old.js')));
    expect(reload).toHaveBeenCalledTimes(1);
    expect(screen.getByRole('status')).toHaveTextContent('Loading');
  });

  it('shows the message instead when it already reloaded in the last 30 seconds, never Loading forever', () => {
    reload.mockReturnValueOnce(false);
    render(app(new TypeError('Failed to fetch dynamically imported module: /assets/DashboardPage-old.js')));
    expect(screen.getByRole('heading', { name: 'Something went wrong' })).toBeInTheDocument();
  });

  it('shows a message with Reload and Go to Home for any other error, never a white page', async () => {
    render(app(new TypeError("Cannot read properties of undefined (reading 'map')")));
    expect(reload).not.toHaveBeenCalled();
    expect(screen.getByRole('heading', { name: 'Something went wrong' })).toBeInTheDocument();
    expect(screen.getByRole('button', { name: 'Reload' })).toBeInTheDocument();
    await userEvent.click(screen.getByRole('link', { name: 'Go to Home' }));
    expect(screen.getByText('Home page')).toBeInTheDocument();
  });

  it('clears the error when you go to another page', async () => {
    render(app(new TypeError('boom')));
    expect(screen.getByRole('heading', { name: 'Something went wrong' })).toBeInTheDocument();
    await userEvent.click(screen.getByRole('link', { name: 'Home link' }));
    expect(screen.getByText('Home page')).toBeInTheDocument();
  });
  it('catches a page file that fails to load through lazy(), as a release does', async () => {
    reload.mockReturnValueOnce(false);
    const Missing = lazy(() => Promise.reject(new TypeError('Failed to fetch dynamically imported module: /assets/DashboardPage-old.js')));
    render(
      <MemoryRouter initialEntries={['/dashboard']}>
        <AppErrorBoundary>
          <Suspense fallback={<p>waiting</p>}>
            <Routes>
              <Route path="/dashboard" element={<Missing />} />
            </Routes>
          </Suspense>
        </AppErrorBoundary>
      </MemoryRouter>,
    );
    expect(await screen.findByRole('heading', { name: 'Something went wrong' })).toBeInTheDocument();
  });
});
