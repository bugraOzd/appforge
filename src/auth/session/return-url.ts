/**
 * Only a path inside this app. Anything else in the address could lead to another site: browsers
 * read `//`, `/\` and `/<tab>/` as the start of a host, and React Router opens such an address.
 */
export function safeReturnUrl(url: string | null): string {
  if (!url?.startsWith('/')) return '/';
  try {
    const { origin, pathname, search, hash } = new URL(url, location.origin);
    // A path like /..//host is only visible after the browser has resolved it.
    return origin === location.origin && !pathname.startsWith('//')
      ? pathname + search + hash
      : '/';
  } catch {
    return '/';
  }
}
