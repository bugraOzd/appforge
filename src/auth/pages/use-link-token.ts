import { useEffect, useState } from 'react';
import { useLocation, useNavigate } from 'react-router';

/**
 * The token of a mail link, which comes after `#token=`. It is removed from the address bar, so
 * that it does not stay in the history or in a copied address. Null when the link has none.
 */
export function useLinkToken(): string | null {
  const { pathname, search, hash } = useLocation();
  const navigate = useNavigate();
  const found = new URLSearchParams(hash.slice(1)).get('token');
  const [token, setToken] = useState(found);
  // Not only once: a second link that is opened in the same tab changes nothing but this part.
  if (found && found !== token) setToken(found);
  useEffect(() => {
    if (found) void navigate({ pathname, search }, { replace: true });
  }, [found, navigate, pathname, search]);
  return token;
}
