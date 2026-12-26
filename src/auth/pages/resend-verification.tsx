import { useState } from 'react';
import { api } from '../api/client';
import { Form } from '../forms/form';
import { emailRule } from '../forms/rules';
import { TextField } from '../forms/text-field';
import { useApiForm } from '../forms/use-api-form';

/** `email` fills in the address, if it is known. */
export function ResendVerification({ email = '' }: { email?: string }) {
  const [sent, setSent] = useState(false);
  const form = useApiForm({
    initial: { email },
    rules: { email: emailRule },
    save: async (values) => {
      setSent(false);
      await api.post('/api/auth/resend-verification', values);
      setSent(true);
    },
  });
  return (
    <>
      <Form form={form} submit="Send a new link">
        <TextField label="Email" type="email" autoComplete="email" field={form.field('email')} />
      </Form>
      <p role="status">
        {sent &&
          'If this address has an unverified account, a mail is on its way. You can ask for another one after a minute.'}
      </p>
    </>
  );
}
