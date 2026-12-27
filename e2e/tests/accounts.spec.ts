import { expect, test } from '@playwright/test'
import { accountButton, card, createAccount, expectEditor, login, loginLink } from './support.ts'

test('a new user registers, verifies the address, logs in and logs out', async ({ page }) => {
  const email = await createAccount(page)
  await login(page, email)
  await expectEditor(page)
  await expect(page).toHaveURL('/')
  await expect(page).toHaveTitle('AppForge')

  // No script may be able to read the session.
  expect(await page.evaluate(() => document.cookie)).toBe('')

  await accountButton(page).click()
  await expect(page.getByText(email)).toBeVisible()
  await page.getByRole('menuitem', { name: 'Profile' }).click()
  await expect(page.getByRole('heading', { name: 'Your profile' })).toBeVisible()
  await page.getByRole('link', { name: 'Back to the editor' }).click()

  await page.reload()
  await expectEditor(page)
  await accountButton(page).click()
  await page.getByRole('menuitem', { name: 'Log out' }).click()
  // The editor stays open for the guest.
  await expect(loginLink(page)).toBeVisible()
  await expectEditor(page)
})

test('going to the login page and back loses no work', async ({ page }) => {
  await page.goto('/')
  await expectEditor(page)
  // Leaves before autosave has written the change.
  await card(page, 'Detail quakeDetail')
    .getByRole('button', { name: /^Delete/ })
    .click()
  await loginLink(page).click()
  await expect(page.getByRole('heading', { name: 'Log in' })).toBeVisible()
  expect(await page.evaluate(() => localStorage.getItem('appforge:autosave'))).not.toContain(
    '"quakeDetail"',
  )

  await page.getByRole('link', { name: 'Back to the editor' }).click()
  await expectEditor(page)
  await expect(card(page, 'Detail quakeDetail')).toBeHidden()
  await page.getByRole('button', { name: 'Undo' }).click()
  await expect(card(page, 'Detail quakeDetail')).toBeVisible()
})

test('a login in another tab does not reload the editor', async ({ context, page: other }) => {
  const email = await createAccount(other)
  const editor = await context.newPage()
  await editor.goto('/')
  await expect(loginLink(editor)).toBeVisible()
  await card(editor, 'Detail quakeDetail')
    .getByRole('button', { name: /^Delete/ })
    .click()

  await login(other, email)
  await expect(accountButton(editor)).toBeVisible()
  // The undo history lives in memory, so it would be gone after a reload.
  await editor.getByRole('button', { name: 'Undo' }).click()
  await expect(card(editor, 'Detail quakeDetail')).toBeVisible()

  await accountButton(other).click()
  await other.getByRole('menuitem', { name: 'Log out' }).click()
  await expect(loginLink(editor)).toBeVisible()
})
