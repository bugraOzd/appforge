import { readdirSync, readFileSync } from 'node:fs'
import { expect, test } from '@playwright/test'
import { DEMO_URL } from '../playwright.config.ts'
import { card, expectEditor, loginLink } from './support.ts'

test('a guest edits and previews an app without a login', async ({ page }) => {
  await page.goto('/')
  await expectEditor(page)
  await page.getByText('Preview', { exact: true }).click()
  await expect(page.getByRole('figure', { name: 'Count per day of time' })).toBeVisible()
  await expect(loginLink(page)).toBeVisible()
})

/** Not a pattern, which would also match the source files in src/auth/api. */
const isApi = (url: URL) => url.pathname.startsWith('/api/')

for (const [name, answer] of [
  ['cannot be reached', 'abort'],
  ['is behind a proxy that answers 502', 502],
  ['never answers', 'hang'],
] as const) {
  test(`the editor works while the API ${name}`, async ({ page }) => {
    let asked = 0
    await page.route(isApi, async (route) => {
      asked++
      if (answer === 'abort') await route.abort()
      else if (answer !== 'hang') await route.fulfill({ status: answer, body: 'Bad gateway' })
    })
    await page.goto('/')
    await expectEditor(page)
    expect(asked).toBeGreaterThan(0)
    await card(page, 'Detail quakeDetail')
      .getByRole('button', { name: /^Delete/ })
      .click()
    await expect(page.getByText('Saved in this browser')).toBeVisible()
    if (answer === 'hang') return

    // The login says what is wrong, and works once the API is back, without a reload.
    await loginLink(page).click()
    await expect(page.getByText('The server cannot be reached.')).toBeVisible()
    await page.unroute(isApi)
    await page.getByRole('button', { name: 'Try again' }).click()
    await expect(page.getByRole('heading', { name: 'Log in' })).toBeVisible()
    await page.getByRole('link', { name: 'Back to the editor' }).click()
    await expect(card(page, 'Detail quakeDetail')).toBeHidden()
    await expect(page.getByRole('button', { name: 'Undo' })).toBeEnabled()
  })
}

test('the build for GitHub Pages has no login and calls no API', async ({ page }) => {
  const requests: string[] = []
  page.on('request', (request) => requests.push(request.url()))
  await page.goto(DEMO_URL)
  await expectEditor(page)
  await page.getByText('Preview', { exact: true }).click()
  await expect(page.getByRole('figure', { name: 'Count per day of time' })).toBeVisible()
  await expect(loginLink(page)).toHaveCount(0)

  expect(requests.filter((url) => !url.startsWith(DEMO_URL))).toEqual([])
  // Not only unused: the code for accounts is not there.
  const scripts = await Promise.all(
    requests.filter((url) => url.endsWith('.js')).map(async (url) => (await fetch(url)).text()),
  )
  expect(scripts.length).toBeGreaterThan(0)
  for (const script of scripts) expect(script).not.toContain('/api/auth')
})

test('the styles of the account pages reach only the account pages', async ({ page }) => {
  const folders = ['../../src/auth', '../../src/app/accounts'].map(
    (path) => new URL(`${path}/`, import.meta.url),
  )
  const files = folders.flatMap((folder) =>
    readdirSync(folder, { recursive: true, encoding: 'utf8' })
      .filter((name) => name.endsWith('.css'))
      .map((name) => new URL(name, folder)),
  )
  expect(files.length).toBeGreaterThan(1)
  await page.goto('about:blank')
  for (const file of files) await page.addStyleTag({ content: readFileSync(file, 'utf8') })

  // The browser reads the rules, so nested ones count with the rule around them.
  const selectors = await page.evaluate(() =>
    [...document.styleSheets].flatMap((sheet) =>
      [...sheet.cssRules].flatMap((rule) =>
        rule instanceof CSSStyleRule ? rule.selectorText.split(', ') : rule.cssText,
      ),
    ),
  )
  expect(selectors.length).toBeGreaterThan(5)
  expect(selectors.filter((selector) => !/^\.(auth\b|af-account-)/.test(selector))).toEqual([])
})
