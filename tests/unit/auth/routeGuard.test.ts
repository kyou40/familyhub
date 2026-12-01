import { resolveRoute, type RouteState } from '@/features/auth/routeGuard';

const base: RouteState = {
  hasSession: true,
  emailConfirmed: true,
  familyId: 'fam-1',
  pendingInvite: null,
  path: '/',
};

describe('resolveRoute (FR-010)', () => {
  it('sends a visitor without a session to /login', () => {
    expect(resolveRoute({ ...base, hasSession: false, path: '/' })).toBe('/login');
  });
  it('lets a visitor stay on public pages', () => {
    for (const path of ['/login', '/signup', '/reset']) {
      expect(resolveRoute({ ...base, hasSession: false, path })).toBeNull();
    }
  });
  it('lets a just-registered visitor without a session wait on /verify', () => {
    expect(resolveRoute({ ...base, hasSession: false, path: '/verify' })).toBeNull();
  });
  it('/join/ABCD2345 stays public when logged out', () => {
    expect(resolveRoute({ ...base, hasSession: false, path: '/join/ABCD2345' })).toBeNull();
  });
  it('routes an unverified user to /verify', () => {
    expect(resolveRoute({ ...base, emailConfirmed: false })).toBe('/verify');
    expect(resolveRoute({ ...base, emailConfirmed: false, path: '/calendar' })).toBe('/verify');
  });
  it('keeps an unverified user on /verify', () => {
    expect(resolveRoute({ ...base, emailConfirmed: false, path: '/verify' })).toBeNull();
  });
  it('treats a confirmed email as verified: no phone is needed (DEC-20)', () => {
    expect(resolveRoute({ ...base, familyId: null })).toBe('/welcome');
  });
  it('routes a verified user with a pending invite and no family to the join screen', () => {
    expect(resolveRoute({ ...base, familyId: null, pendingInvite: 'ABCD2345' })).toBe(
      '/join/ABCD2345',
    );
  });
  it('routes a verified user without a family to /welcome', () => {
    expect(resolveRoute({ ...base, familyId: null })).toBe('/welcome');
  });
  it('keeps a family-less user on /welcome and /join', () => {
    expect(resolveRoute({ ...base, familyId: null, path: '/welcome' })).toBeNull();
    expect(resolveRoute({ ...base, familyId: null, path: '/join/ABCD2345' })).toBeNull();
  });
  it('lets a family-less user reach settings (C.1)', () => {
    expect(resolveRoute({ ...base, familyId: null, path: '/settings' })).toBeNull();
  });
  it('sends a member away from public and onboarding pages to Home', () => {
    for (const path of ['/login', '/signup', '/verify', '/welcome', '/join/ABCD2345']) {
      expect(resolveRoute({ ...base, path })).toBe('/');
    }
  });
  it('lets a member stay on app pages', () => {
    expect(resolveRoute({ ...base, path: '/calendar' })).toBeNull();
  });
});
