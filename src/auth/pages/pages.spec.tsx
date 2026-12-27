import { act, fireEvent, screen, waitFor } from '@testing-library/react';
import { beforeEach, describe, expect, it } from 'vitest';
import { DONE, fakeApi, logInAs, open, UNAUTHORIZED } from '../testing';

const providers = (...names: string[]) => ({
  'GET /api/auth/providers': { status: 200, body: { providers: names } },
});
const input = (label: string) => screen.getByLabelText<HTMLInputElement>(label);
const fill = (label: string, value: string) =>
  fireEvent.change(input(label), { target: { value } });
const press = (name: string) =>
  act(async () => {
    fireEvent.click(screen.getByRole('button', { name }));
    await Promise.resolve();
  });
const errorOf = (label: string) => {
  const ids = input(label).getAttribute('aria-describedby')?.split(' ') ?? [];
  const texts = ids.map((id) => document.getElementById(id));
  return texts.find((element) => element?.className === 'error')?.textContent;
};

describe('account pages', () => {
  beforeEach(() => logInAs(null));

  it('show only the providers that are turned on', async () => {
    fakeApi(providers('some-provider'));
    open('/login');
    const link = await screen.findByText('Continue with some-provider');
    expect(link.getAttribute('href')).toBe('/api/auth/some-provider');
  });

  it.each(['Call%20this%20number', 'constructor'])('do not show the error %s', async (code) => {
    fakeApi(providers());
    open(`/login?error=${code}`);
    expect((await screen.findByText(/The login did not work/)).textContent).toBe(
      'The login did not work. Try again.',
    );
    expect(document.body.textContent).not.toContain('Call this number');
  });

  it('check a registration before it is sent and connect the errors to the fields', async () => {
    const sent = fakeApi(providers());
    open('/register');
    fill('Name', '   ');
    fill('Email', 'ada');
    fill('Password', 'too short');
    await press('Create account');
    expect(errorOf('Name')).toBe('Enter your name.');
    expect(errorOf('Email')).toContain('Enter an email address');
    expect(errorOf('Password')).toBe('Use at least 10 characters.');
    expect(input('Password').getAttribute('aria-invalid')).toBe('true');
    expect(document.activeElement).toBe(input('Name'));
    expect(sent.map(({ route }) => route)).not.toContain('POST /api/auth/register');
  });

  it('do not let the browser shorten a password that is too long', async () => {
    fakeApi(providers());
    open('/register');
    expect(input('Password').maxLength).toBe(-1);
    fill('Password', 'x'.repeat(129));
    await press('Create account');
    expect(errorOf('Password')).toBe('Use at most 128 characters.');
  });

  it('show what the API refuses at the field, until it changes', async () => {
    const message = ['password: This password is too common'];
    fakeApi({ ...providers(), 'POST /api/auth/register': { status: 400, body: { message } } });
    open('/register');
    fill('Name', 'Ada');
    fill('Email', 'ada@example.com');
    fill('Password', 'password1234');
    await press('Create account');
    await waitFor(() => {
      expect(errorOf('Password')).toBe('This password is too common');
    });
    expect(errorOf('Email')).toBeUndefined();
    expect(document.activeElement).toBe(input('Password'));
    fill('Password', 'something else entirely');
    expect(errorOf('Password')).toBeUndefined();
  });

  it('send a form once, also after two clicks', async () => {
    const sent = fakeApi({ 'POST /api/auth/forgot-password': { status: 202 } });
    open('/forgot-password');
    fill('Email', 'ada@example.com');
    const button = screen.getByRole('button', { name: 'Send link' });
    fireEvent.click(button);
    fireEvent.click(button);
    await screen.findByText(/a mail is on its way/);
    expect(sent).toHaveLength(1);
  });

  it('explain a rate limit', async () => {
    fakeApi({ 'POST /api/auth/forgot-password': { status: 429 } });
    open('/forgot-password');
    fill('Email', 'ada@example.com');
    await press('Send link');
    expect((await screen.findByText(/Wait a minute/)).closest('[role=alert]')).not.toBeNull();
  });

  it('verify only after a click and remove the token from the address', async () => {
    const sent = fakeApi({ ...providers(), 'POST /api/auth/verify-email': DONE });
    const { address } = open('/verify-email#token=abc');
    expect(address()).toBe('/verify-email');
    expect(sent).toEqual([]);
    await press('Verify email address');
    expect(await screen.findByText(/Your email address is verified/)).toBeTruthy();
    expect(sent[0]).toMatchObject({ route: 'POST /api/auth/verify-email', body: { token: 'abc' } });
    expect(address()).toBe('/login');
  });

  it('ask for a login after a password reset', async () => {
    const sent = fakeApi({
      ...providers(),
      'POST /api/auth/reset-password': DONE,
      'GET /api/auth/me': UNAUTHORIZED,
      'POST /api/auth/refresh': UNAUTHORIZED,
    });
    const { address } = open('/reset-password#token=abc');
    expect(address()).toBe('/reset-password');
    fill('New password', 'a brand new password');
    await press('Set password');
    expect(await screen.findByText(/Your password was changed/)).toBeTruthy();
    expect(sent[0]?.body).toEqual({ token: 'abc', password: 'a brand new password' });
  });

  it.each(['/verify-email', '/reset-password'])('explain %s without a token', (url) => {
    fakeApi({});
    open(url);
    expect(screen.getByText('This link is not complete.')).toBeTruthy();
  });
});
