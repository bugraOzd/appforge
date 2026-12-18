// Measures how the Table widget behaves with a large dataset, in a real
// browser, on the production build. Run with `npm run bench`.
//
//   npm run bench                      # 50,000 rows, 5 runs
//   npm run bench -- --rows 10000 --runs 3
//
// It needs Google Chrome installed: playwright-core drives the installed
// browser and downloads none. The rows are synthetic (the bundled snapshot
// repeated further back in time, see server/synthetic.ts) and are served by
// intercepting one request, so no large file is written to public/ or dist/.

// Functions passed to page.evaluate() run in the browser and use its globals.
/* global window, document, requestAnimationFrame, MutationObserver */

import { readFileSync } from 'node:fs'
import { cpus } from 'node:os'
import { parseArgs } from 'node:util'
import Papa from 'papaparse'
import { chromium } from 'playwright-core'
import { build, preview } from 'vite'
import { sampleDocument } from '../src/app/sampleDocument.ts'
import { parseCsv } from '../src/data/parseCsv.ts'
import { growRows } from '../server/synthetic.ts'

const { values } = parseArgs({
  options: {
    rows: { type: 'string', default: '50000' },
    runs: { type: 'string', default: '5' },
  },
})
const rowCount = Number(values.rows)
const runs = Number(values.runs)

// Same key and shape as src/editor/persistence.ts writes.
const AUTOSAVE_KEY = 'appforge:autosave'
const DATA_PATH = '/bench/earthquakes-large.csv'

function makeCsv() {
  const sample = parseCsv(
    readFileSync(new URL('../public/data/earthquakes.csv', import.meta.url), 'utf8'),
  )
  const rows = growRows(sample, rowCount)
  return Papa.unparse(rows, { columns: Object.keys(sample[0]) })
}

/** The sample app, reading the large dataset. */
function benchDocument() {
  return {
    ...sampleDocument,
    datasets: sampleDocument.datasets.map((dataset) => ({
      ...dataset,
      source: { type: 'csv', url: DATA_PATH },
    })),
  }
}

/**
 * Runs inside the page. Calls `action`, then resolves with the milliseconds
 * until `done()` is true and the browser has painted the result (the next
 * animation frame plus a task, so layout and paint are included).
 */
function installTimer() {
  window.timeUntil = (action, done) =>
    new Promise((resolve) => {
      const start = performance.now()
      let finished = false
      const finish = () => {
        if (finished || !done()) return
        finished = true
        observer.disconnect()
        requestAnimationFrame(() => setTimeout(() => resolve(performance.now() - start)))
      }
      const observer = new MutationObserver(finish)
      observer.observe(document.body, {
        subtree: true,
        childList: true,
        characterData: true,
        attributes: true,
      })
      action()
      finish()
    })
}

async function measureRun(browser, baseUrl, csv) {
  const page = await browser.newPage({ viewport: { width: 1440, height: 1000 } })
  const document = benchDocument()
  await page.addInitScript(
    ([key, saved]) => localStorage.setItem(key, saved),
    [AUTOSAVE_KEY, JSON.stringify({ savedAt: new Date().toISOString(), document })],
  )
  await page.addInitScript(installTimer)
  await page.route(`**${DATA_PATH}`, (route) =>
    route.fulfill({ status: 200, contentType: 'text/csv', body: csv }),
  )
  await page.goto(baseUrl)
  // The editor's Datasets panel loads the data first, so Preview measures
  // rendering, not downloading and parsing.
  await page.getByText(`${rowCount.toLocaleString('en-US')} rows`).waitFor({ timeout: 120_000 })

  const result = {}
  const previewRadio = await page.getByRole('radio', { name: 'Preview' }).elementHandle()
  result.openPreview = await page.evaluate(
    ([radio, expected]) =>
      window.timeUntil(
        () => radio.click(),
        () =>
          document.querySelector('.af-table caption')?.textContent === expected &&
          document.querySelector('.af-table tbody tr') !== null,
      ),
    [previewRadio, `${rowCount} rows`],
  )

  const header = await page
    .locator('.af-table th button', { hasText: /^mag/ })
    .first()
    .elementHandle()
  for (const [name, direction] of [
    ['sortAscending', 'ascending'],
    ['sortDescending', 'descending'],
  ]) {
    result[name] = await page.evaluate(
      ([button, wanted]) =>
        window.timeUntil(
          () => button.click(),
          () => button.closest('th').getAttribute('aria-sort') === wanted,
        ),
      [header, direction],
    )
  }

  const select = await page.getByRole('combobox', { name: 'magType' }).elementHandle()
  for (const [name, option] of [
    ['filterToMl', 'ml'],
    ['filterToAll', 'All'],
  ]) {
    result[name] = await page.evaluate(
      ([element, label]) => {
        const caption = () => document.querySelector('.af-table caption')?.textContent
        const before = caption()
        return window.timeUntil(
          () => {
            const target = [...element.options].find((o) => o.textContent === label)
            element.value = target.value
            element.dispatchEvent(new Event('change', { bubbles: true }))
          },
          () => caption() !== before,
        )
      },
      [select, option],
    )
  }

  const scroll = await page.evaluate(
    () =>
      new Promise((resolve) => {
        const container = document.querySelector('.af-table-scroll')
        const frames = []
        let last = performance.now()
        let step = 0
        const tick = (now) => {
          frames.push(now - last)
          last = now
          container.scrollTop += 150
          step += 1
          if (step < 120) requestAnimationFrame(tick)
          else resolve(frames.slice(1))
        }
        requestAnimationFrame(tick)
      }),
  )
  result.scrollMedianFrame = median(scroll)
  result.scrollWorstFrame = Math.max(...scroll)
  result.tableRowsInPage = await page.evaluate(
    () => document.querySelectorAll('.af-table tbody tr').length,
  )
  await page.close()
  return result
}

function median(numbers) {
  const sorted = [...numbers].sort((a, b) => a - b)
  const middle = Math.floor(sorted.length / 2)
  return sorted.length % 2 === 1 ? sorted[middle] : (sorted[middle - 1] + sorted[middle]) / 2
}

const labels = {
  openPreview: 'Open Preview until the table is painted (ms)',
  sortAscending: 'Sort by mag, ascending (ms)',
  sortDescending: 'Sort by mag, descending (ms)',
  filterToMl: 'Filter to magType ml (ms)',
  filterToAll: 'Filter back to All (ms)',
  scrollMedianFrame: 'Scrolling: median frame (ms)',
  scrollWorstFrame: 'Scrolling: worst frame (ms)',
  tableRowsInPage: 'Table rows in the page',
}

console.log('Building the app…')
await build({ logLevel: 'error' })
const server = await preview({ preview: { port: 4180 }, logLevel: 'warn' })
const baseUrl = server.resolvedUrls.local[0]
const csv = makeCsv()

let browser
try {
  browser = await chromium.launch({ channel: 'chrome', headless: true })
} catch (error) {
  console.error('Could not start Google Chrome. Is it installed?\n', error.message)
  await server.close()
  process.exit(1)
}

try {
  const results = []
  for (let run = 1; run <= runs; run += 1) {
    console.log(`Run ${run} of ${runs}…`)
    results.push(await measureRun(browser, baseUrl, csv))
  }
  console.log(`\n${rowCount.toLocaleString('en-US')} rows, median of ${runs} runs`)
  console.log(`Chrome ${browser.version()}, ${cpus()[0].model}, ${cpus().length} cores`)
  console.log(`Node ${process.version}, ${new Date().toISOString().slice(0, 10)}\n`)
  console.log('| Measure | Median |\n| --- | ---: |')
  for (const [key, label] of Object.entries(labels)) {
    const value = median(results.map((result) => result[key]))
    console.log(`| ${label} | ${Math.round(value).toLocaleString('en-US')} |`)
  }
} finally {
  await browser.close()
  await server.close()
}
