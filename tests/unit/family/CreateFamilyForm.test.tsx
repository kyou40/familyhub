import { render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import '@/i18n';

const rpcMock = vi.fn();
vi.mock('@/lib/rpc', () => ({ rpc: (...args: unknown[]) => rpcMock(...args) }));

import { CreateFamilyForm } from '@/features/family/CreateFamilyForm';

function renderForm() {
  const qc = new QueryClient();
  return render(
    <QueryClientProvider client={qc}>
      <CreateFamilyForm onCreated={() => {}} />
    </QueryClientProvider>,
  );
}

describe('CreateFamilyForm', () => {
  beforeEach(() => rpcMock.mockReset());

  it('rejects a one-character family name without calling the server', async () => {
    renderForm();
    await userEvent.type(screen.getByLabelText(/family name/i), 'T');
    await userEvent.click(screen.getByRole('button', { name: /create family/i }));
    expect(await screen.findByText('Family name must be 2 to 60 characters.')).toBeInTheDocument();
    expect(rpcMock).not.toHaveBeenCalled();
  });

  it('creates the family with the chosen colour', async () => {
    rpcMock.mockResolvedValue({ id: 'fam-1' });
    renderForm();
    await userEvent.type(screen.getByLabelText(/family name/i), 'Tan family');
    await userEvent.click(screen.getByRole('radio', { name: /sky/i }));
    await userEvent.click(screen.getByRole('button', { name: /create family/i }));
    expect(rpcMock).toHaveBeenCalledWith('create_family', {
      p_name: 'Tan family',
      p_avatar_kind: 'color',
      p_avatar_value: 'sky',
    });
  });
});
