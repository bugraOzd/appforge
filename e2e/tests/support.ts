import { randomUUID } from 'node:crypto'
import { expect, type Page } from '@playwright/test'

/** Matches `mailpit-test` in compose.yaml. */
const MAILPIT_API = 'http://127.0.0.1:8026/api/v1'
const PASSWORD = 'correct horse battery'

/** Waits for the newest mail to an address and returns the link in it. */
async function linkFor(email: string, page: 'verify-email' | 'reset-password') {
  let link = ''
  await expect(async () => {
    const query = encodeURIComponent(`to:"${email}"`)
    const { messages } = (await (await fetch(`${MAILPIT_API}/search?query=${query}`)).json()) as {
      messages: { ID: string }[]
    }
    const message = await fetch(`${MAILPIT_API}/message/${messages[0]?.ID ?? 'none'}`)
    const { Text } = (await message.json()) as { Text: string }
    link = new RegExp(`http\\S+/${page}#token=[\\w-]+`).exec(Text)?.[0] ?? ''
    expect(link).not.toBe('')
  }).toPass({ timeout: 10_000 })
  return link
}

/** Registers and verifies a new account through the pages. Ends on the login page. */
export async function createAccount(page: Page): Promise<string> {
  const email = `user-${randomUUID()}@example.com`
  await page.goto('/register')
  await page.getByLabel('Name').fill('Test User')
  await page.getByLabel('Email').fill(email)
  await page.getByLabel('Password', { exact: true }).fill(PASSWORD)
  await page.getByRole('button', { name: 'Create account' }).click()
  await expect(page.getByRole('heading', { name: 'Check your email' })).toBeVisible()
  await page.goto(await linkFor(email, 'verify-email'))
  await page.getByRole('button', { name: 'Verify email address' }).click()
  await expect(page.getByText('Your email address is verified')).toBeVisible()
  return email
}

/** Expects the login page to be open. */
export async function login(page: Page, email: string) {
  await page.getByLabel('Email').fill(email)
  await page.getByLabel('Password', { exact: true }).fill(PASSWORD)
  await page.getByRole('button', { name: 'Log in' }).click()
}

export const accountButton = (page: Page) =>
  page.getByRole('button', { name: 'Account of Test User' })
export const loginLink = (page: Page) => page.getByRole('link', { name: 'Log in' })
export const card = (page: Page, name: string) => page.getByRole('group', { name })

export async function expectEditor(page: Page) {
  await expect(page.getByRole('main', { name: 'Editor' })).toBeVisible()
  await expect(card(page, 'Table quakeTable')).toBeVisible()
}
