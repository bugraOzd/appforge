/** Texts that one page can ask the login page to show. */
const NOTICES = {
  sessionEnded: 'Your session has ended. Log in again.',
  passwordReset: 'Your password was changed. Log in with the new one.',
  emailVerified: 'Your email address is verified. You can log in now.',
};
type Notice = keyof typeof NOTICES;

/** For `state` of a navigation. Not in the URL, so that nobody can send a link with a notice. */
export const withNotice = (notice: Notice): { notice: Notice } => ({ notice });

/** The text for the state of a location. */
export function noticeIn(state: unknown): string | null {
  const notice = (state as { notice?: unknown } | null)?.notice;
  return typeof notice === 'string' && Object.hasOwn(NOTICES, notice)
    ? NOTICES[notice as Notice]
    : null;
}
