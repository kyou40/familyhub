/** Where a user should be, given their state (FR-010). Null means stay. */
export type RouteState = {
  hasSession: boolean;
  emailConfirmed: boolean;
  familyId: string | null;
  pendingInvite: string | null;
  path: string;
};

export const PENDING_INVITE_KEY = 'fh.pendingInvite';

const PUBLIC_PATHS = ['/login', '/signup'];

function isJoin(path: string): boolean {
  return path === '/join' || path.startsWith('/join/');
}

export function resolveRoute(s: RouteState): string | null {
  const { path } = s;
  // A password reset link signs the user in, so the reset page is always reachable.
  if (path === '/reset') return null;

  const isPublic = PUBLIC_PATHS.includes(path) || isJoin(path);
  // A new account has no session until the email link is opened, so /verify is public too.
  if (!s.hasSession) return isPublic || path === '/verify' ? null : '/login';

  // DEC-20: a confirmed email is enough; v0 collects no phone number.
  if (!s.emailConfirmed) return path === '/verify' ? null : '/verify';

  if (!s.familyId) {
    // C.1: without a family a user reaches onboarding and settings only.
    if (path === '/welcome' || isJoin(path) || path.startsWith('/settings')) return null;
    return s.pendingInvite ? `/join/${s.pendingInvite}` : '/welcome';
  }

  if (isPublic || path === '/verify' || path === '/welcome') return '/';
  return null;
}
