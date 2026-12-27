import { Link, useNavigate } from 'react-router';
import { api } from '../api/client';
import { Form } from '../forms/form';
import { newPasswordRule, PASSWORD_HINT } from '../forms/rules';
import { TextField } from '../forms/text-field';
import { useApiForm } from '../forms/use-api-form';
import { withNotice } from '../session/notice';
import { session } from '../session/session';
import { Page } from '../ui/page';
import { useLinkToken } from './use-link-token';

export function ResetPassword() {
  const token = useLinkToken();
  const navigate = useNavigate();
  const form = useApiForm({
    initial: { password: '' },
    rules: { password: newPasswordRule },
    save: async ({ password }) => {
      await api.post('/api/auth/reset-password', { token, password });
      // The session of this browser has ended too, if it belonged to the same account.
      await session.recheck();
      await navigate('/login', { state: withNotice('passwordReset') });
    },
  });
  return (
    <Page title="Set a new password">
      {token ? (
        <>
          <p>This logs you out on all devices.</p>
          <Form form={form} submit="Set password">
            <TextField
              label="New password"
              type="password"
              autoComplete="new-password"
              hint={PASSWORD_HINT}
              field={form.field('password')}
            />
          </Form>
        </>
      ) : (
        <p className="error" role="alert">
          This link is not complete.
        </p>
      )}
      <p>
        <Link to="/forgot-password">Ask for a new link</Link>
      </p>
    </Page>
  );
}
