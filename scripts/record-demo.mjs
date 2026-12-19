// Records the demo: building the earthquake explorer from an empty canvas,
// then using it in Preview. Run with `npm run record-demo`.
//
// It drives the production build in Google Chrome (playwright-core uses the
// installed browser and downloads none) at a pace a viewer can follow, and
// writes docs/demo.webm (not committed). If ffmpeg is installed, it also
// writes docs/demo.gif, which the README shows. The recording is scripted, not a person using the
// app; the README says so.

// Functions passed to page.evaluate() and addInitScript() run in the browser.
/* global window, document */

import { spawnSync } from 'node:child_process'
import { mkdirSync, mkdtempSync, renameSync, rmSync, statSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { fileURLToPath } from 'node:url'
import { chromium } from 'playwright-core'
import { build, preview } from 'vite'

const VIEWPORT = { width: 1440, height: 900 }
const docsDir = fileURLToPath(new URL('../docs/', import.meta.url))
const webmPath = join(docsDir, 'demo.webm')
const gifPath = join(docsDir, 'demo.gif')

/** Pauses so the viewer can see what just happened. */
const pause = (page, ms = 700) => page.waitForTimeout(ms)

/** A caption at the bottom of the page, and a dot where the mouse is. */
function installOverlay() {
  window.addEventListener('DOMContentLoaded', () => {
    const caption = document.createElement('div')
    caption.id = 'demo-caption'
    Object.assign(caption.style, {
      position: 'fixed',
      left: '50%',
      bottom: '24px',
      transform: 'translateX(-50%)',
      padding: '10px 18px',
      borderRadius: '6px',
      background: 'rgba(28, 33, 39, 0.88)',
      color: '#fff',
      font: '600 18px system-ui, sans-serif',
      zIndex: '100000',
      pointerEvents: 'none',
    })
    const cursor = document.createElement('div')
    Object.assign(cursor.style, {
      position: 'fixed',
      width: '18px',
      height: '18px',
      marginLeft: '-9px',
      marginTop: '-9px',
      borderRadius: '50%',
      background: 'rgba(45, 114, 210, 0.45)',
      border: '2px solid #2d72d2',
      zIndex: '100001',
      pointerEvents: 'none',
      left: '-40px',
      top: '-40px',
    })
    const follow = (event) => {
      cursor.style.left = `${event.clientX}px`
      cursor.style.top = `${event.clientY}px`
    }
    // HTML5 drags fire dragover instead of mousemove while the mouse moves.
    window.addEventListener('mousemove', follow, true)
    window.addEventListener('dragover', follow, true)
    document.body.append(caption, cursor)
  })
}

async function caption(page, text) {
  await page.evaluate((value) => {
    const element = document.getElementById('demo-caption')
    if (!element) return
    element.textContent = value
    element.style.display = value ? 'block' : 'none'
  }, text)
}

async function click(page, locator) {
  await locator.hover()
  await pause(page, 350)
  await locator.click()
  await pause(page, 450)
}

async function select(page, locator, value) {
  await locator.hover()
  await pause(page, 350)
  await locator.selectOption(value)
  await pause(page, 600)
}

const properties = (page) => page.getByRole('complementary', { name: 'Properties' })

/**
 * Drags a widget from the palette so that its top-left corner lands on a grid
 * cell. react-grid-layout centres the dropped widget on the pointer, so the
 * target is the middle of the widget's default size (`w` x `h` cells).
 */
async function dragWidget(page, label, { column, row, w, h }) {
  // Settings low in a tall property panel (such as "Add filter") scroll the
  // page; the target cell may then be above the screen. Start from the top.
  await page.evaluate(() => window.scrollTo({ top: 0, behavior: 'smooth' }))
  await pause(page, 400)
  const source = page.locator('.af-palette-item', { hasText: label })
  await source.hover()
  await pause(page, 300)
  const canvas = page.getByRole('region', { name: 'Canvas' })
  const box = await canvas.boundingBox()
  const gap = 12
  const rowHeight = 48
  const columnWidth = (box.width - gap * 11) / 12
  const target = {
    x: box.x + column * (columnWidth + gap) + (w * columnWidth + (w - 1) * gap) / 2,
    y: box.y + row * (rowHeight + gap) + (h * rowHeight + (h - 1) * gap) / 2,
  }
  // The real mouse in small steps, like a person: react-grid-layout shows its
  // drop preview on dragover and needs it rendered before the drop.
  await page.mouse.down()
  await page.mouse.move(target.x, target.y, { steps: 25 })
  await pause(page, 300)
  await page.mouse.up()
  await pause(page, 700)
}

async function newVariable(page, slotLabel, name) {
  await select(
    page,
    properties(page).getByRole('combobox', { name: slotLabel, exact: true }),
    // The "New variable…" option, as in src/editor/properties/BindingsSection.tsx.
    '\u0000new',
  )
  const input = properties(page).getByRole('textbox', { name: /^New .* variable for/ })
  await input.fill('')
  await input.pressSequentially(name, { delay: 70 })
  await pause(page, 300)
  await click(page, properties(page).getByRole('button', { name: 'Create' }))
}

async function check(page, ...columns) {
  for (const column of columns) {
    // Blueprint draws its own box over the input, so click the label around it.
    const box = properties(page).getByRole('checkbox', { name: column, exact: true })
    await click(page, box.locator('xpath=..'))
  }
}

async function record(page) {
  await page.goto('/')
  await page.getByRole('region', { name: 'Canvas' }).waitFor()
  await caption(page, 'AppForge opens with a sample app. Start from an empty canvas.')
  await pause(page, 2000)
  await click(page, page.getByRole('button', { name: 'New app' }))
  await click(page, page.getByRole('button', { name: 'Start new app' }))

  await caption(page, '1. A filter on magnitude type, writing a new variable')
  await dragWidget(page, 'Filter', { column: 0, row: 0, w: 3, h: 2 })
  await select(
    page,
    properties(page).getByRole('combobox', { name: 'Field', exact: true }),
    'magType',
  )
  await newVariable(page, 'Value', 'magType')

  await caption(page, '2. A bar chart: earthquakes per day, filtered by magType')
  await dragWidget(page, 'Chart', { column: 3, row: 0, w: 6, h: 5 })
  const groupBy = properties(page).getByRole('group', { name: 'Group by' })
  await select(page, groupBy.getByRole('combobox', { name: 'Column' }), 'time')
  await select(page, groupBy.getByRole('combobox', { name: 'Bucket' }), 'day')
  // The Filter writes magType, so the new filter already compares its column.
  await click(page, properties(page).getByRole('button', { name: 'Add filter' }))

  await caption(page, '3. A table, filtered by magType, writing the selected row')
  await dragWidget(page, 'Table', { column: 3, row: 5, w: 6, h: 6 })
  await check(page, 'time', 'place', 'mag', 'magType')
  // The Filter writes magType, so the new filter already compares its column.
  await click(page, properties(page).getByRole('button', { name: 'Add filter' }))
  await newVariable(page, 'Selected row', 'selectedQuake')

  await caption(page, '4. A detail panel showing the selected earthquake')
  await dragWidget(page, 'Detail', { column: 0, row: 2, w: 3, h: 6 })
  await check(page, 'place', 'mag', 'depth', 'time')
  await select(
    page,
    properties(page).getByRole('combobox', { name: 'Row', exact: true }),
    'selectedQuake',
  )

  await caption(page, 'Widgets can also be moved and resized with the keyboard')
  for (const id of ['chart1', 'table1']) {
    const card = page.locator(`[data-widget-id="${id}"]`)
    await card.focus()
    for (let i = 0; i < 3; i += 1) {
      await page.keyboard.press('Shift+ArrowRight')
      await pause(page, 300)
    }
  }
  await pause(page, 800)

  await caption(page, 'Preview: the filter drives the chart and the table')
  await click(page, page.getByRole('radio', { name: 'Preview' }))
  await page.getByRole('table').waitFor()
  await pause(page, 1500)
  await select(page, page.getByRole('combobox', { name: 'magType' }), 'ml')
  await pause(page, 1200)
  await select(page, page.getByRole('combobox', { name: 'magType' }), 'mb')
  await pause(page, 1200)

  await caption(page, 'Clicking a row fills the detail panel')
  const rows = page.getByRole('table').getByRole('row')
  await click(page, rows.nth(2))
  await pause(page, 1200)
  await click(page, rows.nth(5))
  await pause(page, 1200)

  await caption(page, 'Sort by clicking a column header')
  await click(page, page.getByRole('button', { name: /^mag\b/ }).first())
  await click(page, page.getByRole('button', { name: /^mag\b/ }).first())
  await pause(page, 1500)

  await caption(page, 'The app is one JSON document, autosaved and exportable')
  await click(page, page.getByRole('radio', { name: 'Edit' }))
  await pause(page, 2500)
}

function toGif() {
  const ffmpeg = spawnSync('ffmpeg', ['-version'], { stdio: 'ignore' })
  if (ffmpeg.error) {
    console.log('ffmpeg not found: wrote only docs/demo.webm.')
    return
  }
  // One filter graph that builds a palette and then uses it. 8 frames per
  // second at 960 pixels wide keeps text readable at about 6 MB; only the
  // changed part of each frame is stored (diff modes).
  const filters = [
    'fps=8,scale=960:-1:flags=lanczos,split[a][b]',
    '[a]palettegen=max_colors=96:stats_mode=diff[p]',
    '[b][p]paletteuse=dither=bayer:bayer_scale=5:diff_mode=rectangle',
  ].join(';')
  const result = spawnSync(
    'ffmpeg',
    ['-y', '-loglevel', 'error', '-i', webmPath, '-vf', filters, '-loop', '0', gifPath],
    { stdio: 'inherit' },
  )
  if (result.status !== 0) throw new Error('ffmpeg could not convert the recording to a GIF')
  const megabytes = (statSync(gifPath).size / 1024 / 1024).toFixed(1)
  console.log(`Wrote docs/demo.gif (${megabytes} MB).`)
}

mkdirSync(docsDir, { recursive: true })
await build({ logLevel: 'error' })
const server = await preview({ preview: { port: 4181 }, logLevel: 'warn' })
const baseURL = server.resolvedUrls?.local[0]
if (!baseURL) throw new Error('The preview server did not report a URL')

const videoDir = mkdtempSync(join(tmpdir(), 'appforge-demo-'))
const browser = await chromium.launch({ channel: 'chrome', headless: true })
try {
  const context = await browser.newContext({
    baseURL,
    viewport: VIEWPORT,
    recordVideo: { dir: videoDir, size: VIEWPORT },
  })
  await context.addInitScript(installOverlay)
  const page = await context.newPage()
  const started = Date.now()
  try {
    await record(page)
  } catch (error) {
    const screenshot = join(tmpdir(), 'appforge-demo-failure.png')
    await page.screenshot({ path: screenshot })
    console.error(`Recording failed; the page at that moment: ${screenshot}`)
    throw error
  }
  const video = page.video()
  await context.close()
  renameSync(await video.path(), webmPath)
  console.log(`Wrote docs/demo.webm (${Math.round((Date.now() - started) / 1000)} s).`)
  toGif()
} finally {
  await browser.close()
  await server.close()
  rmSync(videoDir, { recursive: true, force: true })
}
