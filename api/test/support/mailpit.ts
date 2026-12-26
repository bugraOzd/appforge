import type { Server } from 'node:http';
import type { INestApplication } from '@nestjs/common';
import { BackgroundTasks } from '../../src/common/background-tasks.js';

/** The ports match the `mailpit-test` service in compose.yaml and the service in CI. */
export const MAILPIT_SMTP = { SMTP_HOST: '127.0.0.1', SMTP_PORT: '1026' };
const MAILPIT_API = 'http://127.0.0.1:8026/api/v1';

export interface Mail {
  Subject: string;
  Text: string;
  HTML: string;
}

async function get<T>(path: string): Promise<T> {
  const response = await fetch(`${MAILPIT_API}${path}`);
  if (!response.ok) throw new Error(`Mailpit answered ${String(response.status)}`);
  return (await response.json()) as T;
}

/** All mails an address received, oldest first, after the application has sent what it has to. */
export async function mailsTo(app: INestApplication<Server>, email: string): Promise<Mail[]> {
  await app.get(BackgroundTasks).drain();
  const query = encodeURIComponent(`to:"${email}"`);
  const { messages } = await get<{ messages: { ID: string }[] }>(`/search?query=${query}`);
  return Promise.all(messages.reverse().map(({ ID }) => get<Mail>(`/message/${ID}`)));
}

/** The token of the only link with a token in a mail. */
export function tokenIn(mail: Mail | undefined, page: 'verify-email' | 'reset-password'): string {
  const token = mail?.Text.match(new RegExp(`/${page}#token=([\\w-]{43})\\s`))?.[1];
  if (!token) throw new Error(`The mail has no ${page} link`);
  return token;
}
