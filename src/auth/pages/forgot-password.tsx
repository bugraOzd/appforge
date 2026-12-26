import { useState } from 'react';
import { Link } from 'react-router';
import { api } from '../api/client';
import { Form } from '../forms/form';
import { emailRule } from '../forms/rules';
import { TextField } from '../forms/text-field';
import { useApiForm } from '../forms/use-api-form';
import { Page } from '../ui/page';

export function ForgotPassword() {
  const [sent, setSent] = useState(false);
  const form = useApiForm({
    initial: { email: '' },
    rules: { email: emailRule },
    save: async (values) => {
      setSent(false);
      await api.post('/api/auth/forgot-password', values);
      setSent(true);
    },
  });
  return (
    <Page title="Forgot your password?">
      <p>Enter your email address and we send you a link to set a new one.</p>
      <Form form={form} submit="Send link">
        <TextField label="Email" type="email" autoComplete="username" field={form.field('email')} />
      </Form>
      <p role="status">
        {sent &&
          'If this address has an account, a mail is on its way. The link works for 30 minutes. You can ask for another one after a minute.'}
      </p>
      <p>
        <Link to="/login">Back to login</Link>
      </p>
    </Page>
  );
}
