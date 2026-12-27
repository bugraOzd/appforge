import { useState } from 'react';
import { api } from '../api/client';
import { Form } from '../forms/form';
import { newPasswordRule, PASSWORD_HINT, required } from '../forms/rules';
import { TextField } from '../forms/text-field';
import { useApiForm } from '../forms/use-api-form';

export function ChangePassword() {
  const [changed, setChanged] = useState(false);
  const form = useApiForm({
    initial: { currentPassword: '', newPassword: '' },
    rules: {
      currentPassword: required('Enter your current password.'),
      newPassword: newPasswordRule,
    },
    save: async (values, reset) => {
      setChanged(false);
      await api.post('/api/auth/change-password', values, { replacesSession: true });
      setChanged(true);
      reset();
    },
  });
  return (
    <>
      <Form form={form} submit="Change password">
        <TextField
          label="Current password"
          type="password"
          autoComplete="current-password"
          field={form.field('currentPassword')}
        />
        <TextField
          label="New password"
          type="password"
          autoComplete="new-password"
          hint={PASSWORD_HINT}
          field={form.field('newPassword')}
        />
      </Form>
      <p role="status">
        {changed && 'Your password was changed, and your other sessions were logged out.'}
      </p>
    </>
  );
}
