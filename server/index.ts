import { readFileSync } from 'node:fs'
import { createServer } from 'node:http'
import { parseArgs } from 'node:util'
import { createYoga } from 'graphql-yoga'
import { parseCsv } from '../src/data/parseCsv.ts'
import { createEarthquakeSchema } from './earthquakes.ts'
import { growRows } from './synthetic.ts'

/**
 * A local GraphQL server for the bundled earthquake snapshot.
 *
 *   npm run server                     # http://localhost:4000/graphql
 *   npm run server -- --rows 50000     # a larger synthetic copy, for performance tests
 *   npm run server -- --port 4100
 */
const { values } = parseArgs({
  options: {
    port: { type: 'string', default: '4000' },
    rows: { type: 'string' },
  },
})

const csvPath = new URL('../public/data/earthquakes.csv', import.meta.url)
const sample = parseCsv(readFileSync(csvPath, 'utf8'))
const rows = values.rows === undefined ? sample : growRows(sample, Number(values.rows))

// CORS is on by default in GraphQL Yoga, so the Vite dev server can call it.
const yoga = createYoga({ schema: createEarthquakeSchema(rows) })
const port = Number(values.port)

createServer(yoga).listen(port, () => {
  const what =
    values.rows === undefined
      ? `the earthquake snapshot (${rows.length} rows)`
      : `${rows.length} synthetic rows`
  console.log(`Serving ${what} at http://localhost:${port}${yoga.graphqlEndpoint}`)
})
