// @vitest-environment node
// Checks the committed snapshot at public/data/earthquakes.csv.
import { readFile, stat } from 'node:fs/promises'
import { fileURLToPath } from 'node:url'
import { describe, expect, it } from 'vitest'
import { MAX_SNAPSHOT_BYTES } from './fetch-sample-data.mjs'

const snapshotPath = fileURLToPath(new URL('../public/data/earthquakes.csv', import.meta.url))

describe('sample earthquake snapshot', () => {
  it('stays under the size limit', async () => {
    const { size } = await stat(snapshotPath)

    expect(size).toBeLessThanOrEqual(MAX_SNAPSHOT_BYTES)
  })

  it('has the columns the app relies on and at least one row', async () => {
    const lines = (await readFile(snapshotPath, 'utf8')).trimEnd().split('\n')
    const header = lines[0].split(',')

    expect(header).toEqual(
      expect.arrayContaining([
        'time',
        'latitude',
        'longitude',
        'depth',
        'mag',
        'magType',
        'place',
        'type',
      ]),
    )
    expect(lines.length).toBeGreaterThan(1)
  })
})
