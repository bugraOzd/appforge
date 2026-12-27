import { useState } from 'react';
import { Link } from 'react-router';
import { session } from '../session/session';
import { Page } from '../ui/page';

export function NotFound() {
  return (
    <Page title="Page not found">
      <p>
        <Link to="/">Go to the start page</Link>
      </p>
    </Page>
  );
}

export function Forbidden() {
  return (
    <Page title="No access">
      <p>Your account does not have the permission for this page.</p>
      <p>
        <Link to="/">Go to the start page</Link>
      </p>
    </Page>
  );
}

/**
 * Instead of a page that needs to know who is logged in, when that is unknown.
 *
 * Different from the template, which reloads the page: work that the browser cannot save would be
 * lost.
 */
export function Unavailable() {
  const [trying, setTrying] = useState(false);
  const tryAgain = async () => {
    if (trying) return;
    setTrying(true);
    await session.start();
    setTrying(false);
  };
  return (
    <Page title="Not available">
      <p className="error" role="alert">
        The server cannot be reached.
      </p>
      <button type="button" aria-disabled={trying || undefined} onClick={() => void tryAgain()}>
        {trying ? 'Trying…' : 'Try again'}
      </button>
    </Page>
  );
}
