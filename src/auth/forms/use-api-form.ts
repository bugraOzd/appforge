import { type SubmitEvent, useRef, useState } from 'react';
import { ApiError } from '../api/api-error';
import { errorMessage } from '../api/error-message';
import type { Rule } from './rules';

export interface Field<V> {
  name: string;
  value: V;
  /** Set once the user has left the field or sent the form. */
  error: string | undefined;
  onChange: (value: V) => void;
  onBlur: () => void;
}

export interface ApiForm<T> {
  field: <K extends keyof T & string>(name: K) => Field<T[K]>;
  /** What is wrong, but belongs to no single field. */
  error: string;
  submitting: boolean;
  onSubmit: (event: SubmitEvent<HTMLFormElement>) => void;
}

interface Settings<T> {
  initial: T;
  /** Rules for fields with text */
  rules: { [K in keyof T as T[K] extends string ? K : never]?: Rule };
  /** `reset` empties the form again. */
  save: (values: T, reset: () => void) => Promise<unknown>;
}

type Errors = Record<string, string | undefined>;

/**
 * A form that is sent to the API. What the API refuses is shown at the field it is about, or above
 * the button. If fields are not valid, the first one gets the focus.
 */
export function useApiForm<T extends object>({ initial, rules, save }: Settings<T>): ApiForm<T> {
  const names = Object.keys(initial);
  const [values, setValues] = useState(initial);
  const [touched, setTouched] = useState<readonly string[]>([]);
  /** From the API, until the field changes */
  const [refused, setRefused] = useState<Errors>({});
  const [error, setError] = useState('');
  const [submitting, setSubmitting] = useState(false);
  const running = useRef(false);

  const problemWith = (name: string): string | undefined => {
    const rule = (rules as Record<string, Rule | undefined>)[name];
    return rule?.((values as Record<string, string>)[name] ?? '');
  };

  const submit = async (form: HTMLFormElement) => {
    // The button is not disabled while the form is sent, see Form.
    if (running.current) return;
    const focus = (name: string) => {
      const element = form.elements.namedItem(name);
      if (element instanceof HTMLElement) element.focus();
    };
    setTouched(names);
    setError('');
    setRefused({});
    const invalid = names.find(problemWith);
    if (invalid) {
      focus(invalid);
      return;
    }
    running.current = true;
    setSubmitting(true);
    try {
      await save(values, () => {
        setValues(initial);
        setTouched([]);
      });
    } catch (failure) {
      const errors = fieldErrors(failure, names);
      const [first] = Object.keys(errors);
      setRefused(errors);
      if (first) focus(first);
      else setError(errorMessage(failure));
    } finally {
      running.current = false;
      setSubmitting(false);
    }
  };

  return {
    error,
    submitting,
    field: (name) => ({
      name,
      value: values[name],
      error: touched.includes(name) ? (problemWith(name) ?? refused[name]) : undefined,
      onChange: (value) => {
        setValues((previous) => ({ ...previous, [name]: value }));
        setRefused((previous) => ({ ...previous, [name]: undefined }));
      },
      onBlur: () => {
        setTouched((previous) => (previous.includes(name) ? previous : [...previous, name]));
      },
    }),
    onSubmit: (event) => {
      event.preventDefault();
      void submit(event.currentTarget);
    },
  };
}

/** The API names the field in validation messages, as in `password: This password is too common`. */
function fieldErrors(error: unknown, names: string[]): Errors {
  const errors: Errors = {};
  if (!(error instanceof ApiError)) return errors;
  for (const text of error.messages) {
    const [, name = '', message = ''] = /^(\w+): (.+)$/s.exec(text) ?? [];
    if (names.includes(name)) errors[name] ??= message;
  }
  return errors;
}
