import { render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import '@/i18n';

const updateMe = vi.fn().mockResolvedValue(undefined);
vi.mock('@/features/profile/api', () => ({ updateMe: (...a: unknown[]) => updateMe(...a) }));
vi.mock('@/features/auth/SessionContext', () => ({
  useMe: () => ({ id: 'u1', textSize: 'normal' }),
}));

import { AppearanceSection } from '@/features/settings/sections/Appearance';

describe('AppearanceSection (FR-100)', () => {
  it('applies Extra large at once and saves it', async () => {
    render(
      <QueryClientProvider client={new QueryClient()}>
        <AppearanceSection />
      </QueryClientProvider>,
    );
    await userEvent.click(screen.getByRole('radio', { name: /extra large/i }));
    expect(document.documentElement.dataset.textSize).toBe('xlarge');
    expect(updateMe).toHaveBeenCalledWith('u1', { text_size: 'xlarge' });
  });
});
