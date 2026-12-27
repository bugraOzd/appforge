import { useId, useState } from 'react';
import type { Field } from './use-api-form';

interface Props {
  label: string;
  field: Field<string>;
  type?: 'text' | 'email' | 'password';
  autoComplete?: string;
  hint?: string;
}

/** A labelled input that shows its errors and connects them for screen readers. */
export function TextField({ label, field, type = 'text', autoComplete = 'off', hint }: Props) {
  const id = useId();
  const [visible, setVisible] = useState(false);
  const { name, value, error, onChange, onBlur } = field;
  const describedBy = [hint && `${id}-hint`, error && `${id}-error`].filter(Boolean).join(' ');
  return (
    <div>
      <label htmlFor={id}>{label}</label>
      <input
        id={id}
        name={name}
        type={visible ? 'text' : type}
        autoComplete={autoComplete}
        value={value}
        onChange={(event) => {
          onChange(event.target.value);
        }}
        onBlur={onBlur}
        aria-invalid={error ? true : undefined}
        aria-describedby={describedBy || undefined}
      />
      {type === 'password' && (
        <button
          type="button"
          className="link"
          aria-pressed={visible}
          aria-controls={id}
          onClick={() => {
            setVisible(!visible);
          }}
        >
          Show {label.toLowerCase()}
        </button>
      )}
      {hint && (
        <p className="hint" id={`${id}-hint`}>
          {hint}
        </p>
      )}
      {error && (
        <p className="error" id={`${id}-error`}>
          {error}
        </p>
      )}
    </div>
  );
}
