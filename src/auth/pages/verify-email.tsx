import { useState } from 'react';
import { Link, useNavigate } from 'react-router';
import { api } from '../api/client';
import { errorMessage } from '../api/error-message';
import { withNotice } from '../session/notice';
import { session } from '../session/session';
import { Page } from '../ui/page';
import { ResendVerification } from './resend-verification';
import { useLinkToken } from './use-link-token';

/**
 * Asks for a click instead of verifying at once. Some mail scanners open every link, and would
 * otherwise verify an address whose owner has not agreed to it.
 */
export function VerifyEmail() {
  const token = useLinkToken();
  return (
    <Page title="Verify your email address">
      {/* The key forgets an earlier error when another link is opened. */}
      {token ? <Verify key={token} token={token} /> : <Failed error="This link is not complete." />}
    </Page>
  );
}

function Verify({ token }: { token: string }) {
  const navigate = useNavigate();
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');

  const verify = async () => {
    if (busy) return;
    setBusy(true);
    try {
      await api.post('/api/auth/verify-email', { token });
      if (session.getState().user) {
        await session.load();
        await navigate('/');
      } else {
        await navigate('/login', { state: withNotice('emailVerified') });
      }
    } catch (failure) {
      setError(errorMessage(failure));
    } finally {
      setBusy(false);
    }
  };

  if (error) return <Failed error={error} />;
  return (
    <>
      <p>Continue only if you created this account yourself.</p>
      <button type="button" aria-disabled={busy || undefined} onClick={() => void verify()}>
        Verify email address
      </button>
    </>
  );
}

function Failed({ error }: { error: string }) {
  return (
    <>
      <p className="error" role="alert">
        {error}
      </p>
      <p>Links work once and for 24 hours. You can ask for a new one.</p>
      <ResendVerification />
      <p>
        <Link to="/login">Back to login</Link>
      </p>
    </>
  );
}
