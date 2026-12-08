import { fireEvent, render, screen, waitFor } from '@testing-library/react';
import '@/i18n';

const signInWithPassword = vi.fn();
vi.mock('@/lib/supabase', () => ({ supabase: { auth: { signInWithPassword: (a: unknown) => signInWithPassword(a) } } }));

import { DEMO_MEMBERS, DemoLogin } from '@/features/auth/DemoLogin';

describe('DemoLogin (TS-23)', () => {
  beforeEach(() => {
    signInWithPassword.mockReset().mockResolvedValue({ data: {}, error: null });
    vi.stubEnv('VITE_DEMO_MODE', 'true');
    vi.stubEnv('VITE_DEMO_PASSWORD', 'demo-password');
  });
  afterEach(() => vi.unstubAllEnvs());

  it('offers one button per demo member', () => {
    render(<DemoLogin captchaToken="token" />);
    for (const name of ['Mum', 'Dad', 'Kid']) expect(screen.getByRole('button', { name })).toBeInTheDocument();
  });

  it('signs in as that member with the demo password and the CAPTCHA token', async () => {
    render(<DemoLogin captchaToken="token" />);
    fireEvent.click(screen.getByRole('button', { name: 'Dad' }));
    await waitFor(() =>
      expect(signInWithPassword).toHaveBeenCalledWith({
        email: DEMO_MEMBERS[1]!.email,
        password: 'demo-password',
        options: { captchaToken: 'token' },
      }),
    );
  });

  it('asks for a fresh CAPTCHA after a failed try, so the next click is not refused (DEC-66)', async () => {
    signInWithPassword.mockResolvedValueOnce({ data: {}, error: { name: 'AuthApiError', status: 400, message: 'Invalid login credentials' } });
    const onFailed = vi.fn();
    render(<DemoLogin captchaToken="token" onFailed={onFailed} />);
    fireEvent.click(screen.getByRole('button', { name: 'Mum' }));
    await waitFor(() => expect(onFailed).toHaveBeenCalledTimes(1));
    expect(screen.getByText('Email address or password is incorrect.')).toBeInTheDocument();
  });

  it('keeps the CAPTCHA after a successful sign-in', async () => {
    const onFailed = vi.fn();
    render(<DemoLogin captchaToken="token" onFailed={onFailed} />);
    fireEvent.click(screen.getByRole('button', { name: 'Kid' }));
    await waitFor(() => expect(signInWithPassword).toHaveBeenCalledTimes(1));
    expect(onFailed).not.toHaveBeenCalled();
  });

  it('is hidden outside demo mode', () => {
    vi.stubEnv('VITE_DEMO_MODE', 'false');
    const { container } = render(<DemoLogin captchaToken="token" />);
    expect(container).toBeEmptyDOMElement();
  });
});
