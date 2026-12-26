import { button, link, type MailContent } from '../mail/render-mail.js';

/**
 * The texts of the mails. docs/mails.md says how to change them and how to add one.
 *
 * The display name is left out of mails to unverified addresses. Anyone can register someone
 * else's address, and would otherwise choose text that this application then sends to them.
 */

export const verifyEmailMail = (url: string): MailContent => ({
  subject: 'Verify your email address',
  body: [
    'Please confirm that this email address belongs to you.',
    button('Verify email address', url),
    'The link works once and expires in 24 hours.',
    'If you did not create an account, ignore this mail and do not open the link.',
  ],
});

/** For a registration with an address that is taken but not verified yet. */
export const registeredAgainMail = (url: string, resetPageUrl: string): MailContent => ({
  subject: 'Verify your email address',
  body: [
    'Someone registered with this email address, but an unverified account already exists for it. That account keeps the password from its first registration.',
    button('Verify email address', url),
    'The link works once and expires in 24 hours.',
    'If you do not know the password, or someone else may have created the account, do not use the link above. Set your own password instead, which also verifies your address.',
    link('Set your own password', resetPageUrl),
    'If you did not register at all, ignore this mail.',
  ],
});

export const accountExistsMail = (displayName: string, resetPageUrl: string): MailContent => ({
  subject: 'You already have an account',
  body: [
    `Hello ${displayName},`,
    'Someone tried to register with your email address. You already have an account, and nothing was changed.',
    'If this was you, log in as usual. If you forgot your password, set a new one.',
    link('Set a new password', resetPageUrl),
    'If this was not you, there is nothing you need to do.',
  ],
});

export const resetPasswordMail = (url: string): MailContent => ({
  subject: 'Reset your password',
  body: [
    'Someone asked to reset the password of the account with this email address.',
    button('Set a new password', url),
    'The link works once and expires in 30 minutes.',
    'If this was not you, ignore this mail. Your password stays the same.',
  ],
});

export const passwordChangedMail = (displayName: string, resetPageUrl: string): MailContent => ({
  subject: 'Your password was changed',
  body: [
    `Hello ${displayName},`,
    'The password of your account was just changed, and your other sessions were logged out.',
    'If this was not you, set a new password now.',
    link('Set a new password', resetPageUrl),
  ],
});
