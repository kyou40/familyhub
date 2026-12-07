import { Component, type ErrorInfo, type ReactNode } from 'react';
import { useTranslation } from 'react-i18next';
import { Link, useLocation } from 'react-router-dom';
import { Button } from '@/components/ui/button';
import { isChunkLoadError, reloadForNewVersion } from '@/lib/chunkReload';

/**
 * DEC-40: no error leaves a white page. A page file removed by a release reloads the app
 * once; anything else shows a message with Reload and Go to Home. Going to another page
 * clears it.
 */
export function AppErrorBoundary({ children }: { children: ReactNode }) {
  const { pathname } = useLocation();
  return <Boundary resetKey={pathname}>{children}</Boundary>;
}

/** reloading: null until componentDidCatch decides, then whether the page is reloading. */
type State = { error: unknown; reloading: boolean | null; key: string };

class Boundary extends Component<{ resetKey: string; children: ReactNode }, State> {
  state: State = { error: null, reloading: null, key: this.props.resetKey };

  static getDerivedStateFromError(error: unknown): Partial<State> {
    return { error, reloading: null };
  }

  static getDerivedStateFromProps(props: { resetKey: string }, state: State): Partial<State> | null {
    return props.resetKey !== state.key ? { error: null, reloading: null, key: props.resetKey } : null;
  }

  componentDidCatch(error: unknown, info: ErrorInfo): void {
    if (isChunkLoadError(error) && reloadForNewVersion()) {
      this.setState({ reloading: true });
      return;
    }
    this.setState({ reloading: false });
    console.error('Page error', error, info.componentStack);
  }

  render() {
    const { error, reloading } = this.state;
    if (error === null) return this.props.children;
    if (isChunkLoadError(error) && reloading !== false) return <Reloading />;
    return <PageError />;
  }
}

function Reloading() {
  const { t } = useTranslation();
  return (
    <p role="status" className="p-6 text-muted">
      {t('common.loading')}
    </p>
  );
}

function PageError() {
  const { t } = useTranslation();
  return (
    <section role="alert" className="mx-auto flex max-w-md flex-col gap-3 p-6">
      <h1 className="text-xl font-semibold">{t('errors.page.title')}</h1>
      <p className="text-muted">{t('errors.page.body')}</p>
      <div className="flex flex-wrap gap-2">
        <Button onClick={() => window.location.reload()}>{t('errors.page.reload')}</Button>
        <Button asChild variant="secondary">
          <Link to="/">{t('errors.page.home')}</Link>
        </Button>
      </div>
    </section>
  );
}
