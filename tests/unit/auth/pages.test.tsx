import { render, screen } from '@testing-library/react';
import { MemoryRouter } from 'react-router-dom';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import type { ReactNode } from 'react';
import '@/i18n';

vi.mock('@/lib/supabase', () => ({
  supabase: {
    auth: {
      onAuthStateChange: () => ({ data: { subscription: { unsubscribe: () => {} } } }),
      getSession: async () => ({ data: { session: null } }),
    },
  },
}));
vi.mock('@/features/auth/SessionContext', () => ({
  useAuth: () => ({ me: null, session: null }),
}));

import { LoginPage } from '@/features/auth/LoginPage';
import { SignupPage } from '@/features/auth/SignupPage';
import { ResetPage } from '@/features/auth/ResetPage';
import { VerifyPage } from '@/features/auth/VerifyPage';

function wrap(ui: ReactNode) {
  return render(
    <QueryClientProvider client={new QueryClient()}>
      <MemoryRouter>{ui}</MemoryRouter>
    </QueryClientProvider>,
  );
}

// DEC-20: v0 collects no phone number; email is the only sign-in identifier.
describe('auth pages without a phone number', () => {
  it('login offers email only', () => {
    wrap(<LoginPage />);
    expect(screen.getByLabelText(/email/i)).toHaveAttribute('type', 'email');
    expect(screen.queryByRole('button', { name: /phone/i })).not.toBeInTheDocument();
  });

  it('sign-up has no phone field', () => {
    wrap(<SignupPage />);
    expect(screen.getByLabelText(/email/i)).toBeInTheDocument();
    expect(screen.queryByLabelText(/phone/i)).not.toBeInTheDocument();
  });

  it('password reset asks for an email address only', () => {
    wrap(<ResetPage />);
    expect(screen.getByLabelText(/email/i)).toHaveAttribute('type', 'email');
    expect(screen.queryByText(/phone/i)).not.toBeInTheDocument();
  });

  it('verify asks only for the email link', () => {
    wrap(<VerifyPage />);
    expect(screen.getByRole('heading', { name: /email/i, level: 1 })).toBeInTheDocument();
    expect(screen.queryByText(/phone|sms/i)).not.toBeInTheDocument();
  });
});

// DEC-59: the confirmation email often lands in Junk or Spam.
describe('email hints', () => {
  it('verify says to check the Junk or Spam folder', () => {
    wrap(<VerifyPage />);
    expect(screen.getByText(/junk or spam/i)).toBeInTheDocument();
  });
});
