import { useEffect, useState } from 'react';
import { Link, useLocation, useSearchParams } from 'react-router';
import { isUnauthorized } from '../api/api-error';
import { Form } from '../forms/form';
import { emailRule, required } from '../forms/rules';
import { TextField } from '../forms/text-field';
import { useApiForm } from '../forms/use-api-form';
import { noticeIn } from '../session/notice';
import { session } from '../session/session';
import { Page } from '../ui/page';
import { SocialLogin } from './social-login';

/** The codes that the API adds to the address after a social login that did not work. */
const SOCIAL_ERRORS = new Map([
  ['oauth_cancelled', 'The login was cancelled.'],
  [
    'oauth_email_not_verified',
    'The provider has not verified your email address. Verify it there first, or log in with a password.',
  ],
]);

/** After the login, `GuestOnly` leads to the page that the user wanted to see. */
export function Login() {
  const notice = noticeIn(useLocation().state);
  const [query] = useSearchParams();
  const errorCode = query.get('error');
  const [refused, setRefused] = useState(false);
  const form = useApiForm({
    initial: { email: '', password: '' },
    rules: { email: emailRule, password: required('Enter your password.') },
    save: async (credentials) => {
      setRefused(false);
      try {
        await session.login(credentials);
      } catch (error) {
        setRefused(isUnauthorized(error));
        throw error;
      }
    },
  });

  // The notice has said it. Otherwise it would come again at the next page that needs a login.
  useEffect(() => {
    session.forgetEnd();
  }, []);

  return (
    <Page title="Log in">
      {notice && (
        <p className="notice" role="status">
          {notice}
        </p>
      )}
      {errorCode && (
        <p className="error" role="alert">
          {SOCIAL_ERRORS.get(errorCode) ?? 'The login did not work. Try again.'}
        </p>
      )}
      <Form form={form} submit="Log in">
        <TextField label="Email" type="email" autoComplete="username" field={form.field('email')} />
        <TextField
          label="Password"
          type="password"
          autoComplete="current-password"
          field={form.field('password')}
        />
      </Form>
      {refused && (
        <p className="hint">
          If you have not verified your email address yet, use the link in the latest mail from us.
        </p>
      )}
      <SocialLogin />
      <p>
        <Link to="/forgot-password">Forgot your password?</Link>
      </p>
      <p>
        No account yet? <Link to="/register">Create one</Link>
      </p>
    </Page>
  );
}
