import { expect, type Page, test } from '@playwright/test'
import { syntheticStatementPdf } from '../../src/data/pdf/testPdf.ts'
import { WEB_IMAGE } from '../playwright.config.ts'
import { expectEditor } from './support.ts'

/** Another site that allows requests from everywhere. Nothing leaves this machine. */
const OTHER_SITE = 'https://data.example.com'
const headers = { 'Access-Control-Allow-Origin': '*', 'Access-Control-Allow-Headers': '*' }

/**
 * zod tries out once whether it may create code from text, and does without when the policy says
 * no. The browser reports the attempt all the same.
 */
const EXPECTED_VIOLATIONS = WEB_IMAGE ? ['script-src: eval'] : []

const dialog = (page: Page) => page.getByRole('dialog', { name: 'Add dataset' })

async function openDialog(page: Page, tab: string) {
  await page.getByRole('button', { name: 'Add dataset' }).click()
  await dialog(page).getByRole('tab', { name: tab }).click()
}

let violations: string[]
let otherRequests: string[]

test.beforeEach(async ({ page }) => {
  violations = []
  otherRequests = []
  await page.exposeFunction('reportViolation', (text: string) => violations.push(text))
  await page.addInitScript(() => {
    document.addEventListener('securitypolicyviolation', (event) => {
      const { reportViolation } = window as unknown as { reportViolation: (text: string) => void }
      reportViolation(`${event.violatedDirective}: ${event.blockedURI}`)
    })
  })
  page.on('request', (request) => {
    if (request.url().startsWith(OTHER_SITE)) otherRequests.push(request.url())
  })
  await page.route(`${OTHER_SITE}/**`, async (route) => {
    const path = new URL(route.request().url()).pathname
    if (path === '/rows.csv')
      await route.fulfill({ headers, body: 'city,people\nIzmir,3\nBonn,1\n' })
    if (path === '/rows.json') await route.fulfill({ headers, json: [{ city: 'Izmir' }] })
    if (path === '/graphql') {
      await route.fulfill({
        headers,
        json: { data: { places: [{ city: 'Izmir' }, { city: 'Bonn' }] } },
      })
    }
  })
  const response = await page.goto('/')
  if (WEB_IMAGE) {
    expect(response?.headers()['content-security-policy']).toContain("script-src 'self';")
  }
  await expectEditor(page)
})

test('datasets load from other sites', async ({ page }) => {
  await openDialog(page, 'CSV URL')
  await dialog(page).getByLabel('CSV file URL').fill(`${OTHER_SITE}/rows.csv`)
  await dialog(page).getByRole('button', { name: 'Load preview' }).click()
  await expect(dialog(page).getByText('2 rows, 2 columns')).toBeVisible()
  await dialog(page).getByRole('tab', { name: 'JSON URL' }).click()
  await dialog(page).getByRole('textbox', { name: 'JSON URL' }).fill(`${OTHER_SITE}/rows.json`)
  await dialog(page).getByRole('button', { name: 'Load preview' }).click()
  await expect(dialog(page).getByText('1 rows, 1 columns')).toBeVisible()
  await dialog(page).getByRole('button', { name: 'Cancel' }).click()

  // A GraphQL dataset, as an imported app.
  const app = {
    version: 4,
    datasets: [
      {
        id: 'places',
        source: { type: 'graphql', url: `${OTHER_SITE}/graphql`, query: '{ places { city } }' },
      },
    ],
    variables: [],
    layout: [{ i: 'table', x: 0, y: 0, w: 6, h: 6 }],
    widgets: [{ id: 'table', type: 'table', props: { dataset: 'places', columns: ['city'] } }],
  }
  await page.getByLabel('App file to import').setInputFiles({
    name: 'app.json',
    mimeType: 'application/json',
    buffer: Buffer.from(JSON.stringify(app)),
  })
  await page.getByText('Preview', { exact: true }).click()
  await expect(page.getByRole('cell', { name: 'Bonn' })).toBeVisible()

  expect(otherRequests).toHaveLength(3)
  expect(violations).toEqual(EXPECTED_VIOLATIONS)
})

test('a PDF is converted in the browser', async ({ page }) => {
  const uploads: string[] = []
  page.on('request', (request) => {
    if (request.method() !== 'GET') uploads.push(request.url())
  })
  await openDialog(page, 'From PDF')
  await dialog(page)
    .getByLabel('PDF file')
    .setInputFiles({
      name: 'statement.pdf',
      mimeType: 'application/pdf',
      buffer: Buffer.from(syntheticStatementPdf()),
    })
  await expect(dialog(page).getByText('5 rows, 3 columns')).toBeVisible()
  const download = page.waitForEvent('download')
  await dialog(page).getByRole('button', { name: 'Download Excel' }).click()
  expect((await download).suggestedFilename()).toBe('statement.xlsx')
  await dialog(page).getByRole('button', { name: 'Add dataset' }).click()

  await page.getByText('Data', { exact: true }).click()
  await page.getByLabel('Dataset').selectOption('statement')
  await expect(page.getByRole('cell', { name: 'Salary' })).toBeVisible()
  // The session refresh of a guest is the only one that may appear.
  expect(uploads.filter((url) => !url.endsWith('/api/auth/refresh'))).toEqual([])
  expect(violations).toEqual(EXPECTED_VIOLATIONS)
})
