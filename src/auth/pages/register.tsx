import { useState } from 'react';
import { Link } from 'react-router';
import { api } from '../api/client';
import { Form } from '../forms/form';
import { emailRule, newPasswordRule, PASSWORD_HINT, requiredText } from '../forms/rules';
import { TextField } from '../forms/text-field';
import { useApiForm } from '../forms/use-api-form';
import { Page } from '../ui/page';
import { ResendVerification } from './resend-verification';
import { SocialLogin } from './social-login';

const TITLE = 'Create an account';

export function Register() {
  const [registeredEmail, setRegisteredEmail] = useState('');
  const form = useApiForm({
    initial: { displayName: '', email: '', password: '' },
    rules: {
      displayName: requiredText('Enter your name.', 100),
      email: emailRule,
      password: newPasswordRule,
    },
    save: async (values) => {
      await api.post('/api/auth/register', values);
      setRegisteredEmail(values.email);
    },
  });

  if (registeredEmail) {
    return (
      <Page title={TITLE} heading="Check your email">
        {/* The same for a new and a taken address, like the answer of the API. */}
        <p role="status">We sent a mail to {registeredEmail}. Follow it to finish.</p>
        <h2>No mail?</h2>
        <p>Look in your spam folder, or ask for a new link.</p>
        <ResendVerification email={registeredEmail} />
        <p>
          <Link to="/login">Back to login</Link>
        </p>
      </Page>
    );
  }
  return (
    <Page title={TITLE}>
      <Form form={form} submit="Create account">
        <TextField label="Name" autoComplete="name" field={form.field('displayName')} />
        <TextField label="Email" type="email" autoComplete="username" field={form.field('email')} />
        <TextField
          label="Password"
          type="password"
          autoComplete="new-password"
          hint={PASSWORD_HINT}
          field={form.field('password')}
        />
      </Form>
      <SocialLogin />
      <p>
        Already have an account? <Link to="/login">Log in</Link>
      </p>
    </Page>
  );
}
