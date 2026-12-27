import type { ReactNode } from 'react';
import { Navigate, useLocation, useSearchParams } from 'react-router';
import type { Permission } from '../api/models';
import { Forbidden, Unavailable } from '../pages/message-pages';
import { withNotice } from './notice';
import { safeReturnUrl } from './return-url';
import { useSession } from './use-session';

/*
 * These guards only decide which page to show. The API checks every request on its own.
 */

/** For pages that need a login. Comes back to the page afterwards. */
export function RequireLogin({ children }: { children: ReactNode }) {
  const { user, unavailable, endedBy } = useSession();
  const { pathname, search, hash } = useLocation();
  if (user) return children;
  if (user === undefined) return unavailable ? <Unavailable /> : null;
  const url = pathname + search + hash;
  const query = url === '/' || endedBy === 'logout' ? '' : `?returnUrl=${encodeURIComponent(url)}`;
  return (
    <Navigate
      to={`/login${query}`}
      replace
      state={endedBy === 'expiry' ? withNotice('sessionEnded') : null}
    />
  );
}

/** For pages that make no sense while logged in. Also leads back to the page after a login. */
export function GuestOnly({ children }: { children: ReactNode }) {
  const { user, unavailable } = useSession();
  const [query] = useSearchParams();
  if (user) return <Navigate to={safeReturnUrl(query.get('returnUrl'))} replace />;
  if (user === undefined) return unavailable ? <Unavailable /> : null;
  return children;
}

/** Keeps the address of a refused page, so that the user sees which one it was. */
export function RequirePermission(props: { permission: Permission; children: ReactNode }) {
  const { can } = useSession();
  return <RequireLogin>{can(props.permission) ? props.children : <Forbidden />}</RequireLogin>;
}

/**
 * Shows something only to users with a permission. This keeps the page tidy and protects nothing.
 * The API has to check the permission as well.
 */
export function HasPermission(props: { permission: Permission; children: ReactNode }) {
  return useSession().can(props.permission) ? props.children : null;
}
