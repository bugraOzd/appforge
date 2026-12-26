import { useState } from 'react';
import { api } from '../api/client';
import { errorMessage } from '../api/error-message';
import { providerLabel, useProviders } from '../pages/providers';
import { session } from '../session/session';
import { useSession } from '../session/use-session';
import { Page } from '../ui/page';
import { ChangePassword } from './change-password';

export function Profile() {
  const { user } = useSession();
  const enabledProviders = useProviders();
  const [linkSent, setLinkSent] = useState(false);
  const [error, setError] = useState('');
  if (!user) return null;
  // Also linked ones that are turned off, so that they can be unlinked.
  const providers = [...new Set([...enabledProviders, ...user.linkedProviders])];

  const run = async (task: () => Promise<void>) => {
    setError('');
    try {
      await task();
    } catch (failure) {
      setError(errorMessage(failure));
    }
  };
  const sendPasswordLink = () =>
    run(async () => {
      await api.post('/api/auth/forgot-password', { email: user.email });
      setLinkSent(true);
    });
  const unlink = (provider: string) =>
    run(async () => {
      await api.delete(`/api/auth/${encodeURIComponent(provider)}`);
      await session.load();
    });

  return (
    <Page title="Your profile">
      <dl>
        <dt>Name</dt>
        <dd>{user.displayName}</dd>
        <dt>Email</dt>
        <dd>
          {user.email}
          {!user.emailVerified && ' (not verified)'}
        </dd>
      </dl>

      <h2>Password</h2>
      {user.hasPassword ? (
        <ChangePassword />
      ) : (
        <>
          <p>
            Your account has no password. To set one, get a link by mail. Using it logs you out on
            all devices.
          </p>
          <button type="button" onClick={() => void sendPasswordLink()}>
            Send link
          </button>
          <p role="status">{linkSent && 'A mail is on its way.'}</p>
        </>
      )}

      {providers.length > 0 && (
        <>
          <h2>Linked accounts</h2>
          <ul className="plain rows">
            {providers.map((provider) => (
              <li key={provider}>
                {providerLabel(provider)}
                {user.linkedProviders.includes(provider) ? (
                  <button type="button" className="secondary" onClick={() => void unlink(provider)}>
                    Unlink {providerLabel(provider)}
                  </button>
                ) : (
                  <span className="hint">Not linked</span>
                )}
              </li>
            ))}
          </ul>
          <p className="hint">
            To link an account, log out and log in with it. It must use the same email address.
          </p>
        </>
      )}
      <div role="alert">{error && <p className="error">{error}</p>}</div>
    </Page>
  );
}
