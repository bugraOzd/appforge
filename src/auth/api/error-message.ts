import { ApiError } from './api-error';

/** What to tell the user about a failed request. */
export function errorMessage(error: unknown): string {
  if (!(error instanceof ApiError)) return 'Something went wrong.';
  if (error.status === 0) return 'The server cannot be reached. Check your connection.';
  if (error.status === 429) return 'Too many attempts. Wait a minute, then try again.';
  if (error.status >= 500) return 'The server has a problem. Try again later.';
  if (error.status === 401 && error.path !== '/api/auth/login') {
    return 'Your session has ended. Log in again.';
  }
  return error.messages.join(' ') || 'Something went wrong.';
}
