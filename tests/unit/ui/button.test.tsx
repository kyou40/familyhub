import { render, screen } from '@testing-library/react';
import { MemoryRouter, Link } from 'react-router-dom';
import { Button } from '@/components/ui/button';

describe('Button', () => {
  it('renders a link when asChild is set', () => {
    render(
      <MemoryRouter>
        <Button asChild>
          <Link to="/signup">Sign up to join</Link>
        </Button>
      </MemoryRouter>,
    );
    expect(screen.getByRole('link', { name: 'Sign up to join' })).toHaveAttribute(
      'href',
      '/signup',
    );
  });

  it('shows a busy state while loading', () => {
    render(<Button loading>Save</Button>);
    const button = screen.getByRole('button', { name: 'Save' });
    expect(button).toBeDisabled();
    expect(button).toHaveAttribute('aria-busy', 'true');
  });
});
