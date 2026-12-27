import type { ReactNode } from 'react';
import type { ApiForm } from './use-api-form';

interface Props<T> {
  form: ApiForm<T>;
  /** The text of the button that sends it */
  submit: string;
  children: ReactNode;
  /** What comes after that button */
  after?: ReactNode;
}

/**
 * A form with its submit button, and above it the errors that belong to no single field. The button
 * is never disabled: that would take the focus away, and a second submit is ignored anyway.
 */
export function Form<T>({ form, submit, children, after }: Props<T>) {
  return (
    <form noValidate onSubmit={form.onSubmit}>
      {children}
      <div>
        <div role="alert">{form.error && <p className="error">{form.error}</p>}</div>
        <button type="submit" aria-disabled={form.submitting || undefined}>
          {submit}
        </button>
      </div>
      {after}
    </form>
  );
}
