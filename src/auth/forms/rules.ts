/** Returns what is wrong with a value. */
export type Rule = (value: string) => string | undefined;

const PASSWORD_MIN = 10;
const PASSWORD_MAX = 128;

export const PASSWORD_HINT = `At least ${String(PASSWORD_MIN)} characters. A few random words work well.`;

export const required =
  (message: string): Rule =>
  (value) =>
    value ? undefined : message;

/** Like `required`, but spaces alone are not enough. */
export const requiredText =
  (message: string, max: number): Rule =>
  (value) =>
    value.trim() ? maxLength(max)(value) : message;

export const maxLength =
  (max: number): Rule =>
  (value) =>
    value.length > max ? `Use at most ${String(max)} characters.` : undefined;

export const emailRule: Rule = (value) => {
  if (!value) return 'Enter your email address.';
  // Only finds typing mistakes. The API and the mail that it sends decide.
  return /^[^\s@]+@[^\s@]+$/.test(value)
    ? undefined
    : 'Enter an email address like name@example.com.';
};

/** The same limits as in the API, which also refuses common passwords. */
export const newPasswordRule: Rule = (value) => {
  if (!value) return 'Enter a password.';
  if (value.length < PASSWORD_MIN) return `Use at least ${String(PASSWORD_MIN)} characters.`;
  return maxLength(PASSWORD_MAX)(value);
};
