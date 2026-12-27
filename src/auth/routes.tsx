import type { RouteObject } from 'react-router';
import { ForgotPassword } from './pages/forgot-password';
import { Login } from './pages/login';
import { Register } from './pages/register';
import { ResetPassword } from './pages/reset-password';
import { VerifyEmail } from './pages/verify-email';
import { Profile } from './profile/profile';
import { GuestOnly, RequireLogin } from './session/guards';

/** The mails link to /verify-email and /reset-password, and the API redirects to /login. */
export const authRoutes: RouteObject[] = [
  {
    path: '/login',
    element: (
      <GuestOnly>
        <Login />
      </GuestOnly>
    ),
  },
  {
    path: '/register',
    element: (
      <GuestOnly>
        <Register />
      </GuestOnly>
    ),
  },
  // The pages for mail links are open to everyone: another account may be logged in here.
  { path: '/verify-email', element: <VerifyEmail /> },
  { path: '/forgot-password', element: <ForgotPassword /> },
  { path: '/reset-password', element: <ResetPassword /> },
  {
    path: '/profile',
    element: (
      <RequireLogin>
        <Profile />
      </RequireLogin>
    ),
  },
];
