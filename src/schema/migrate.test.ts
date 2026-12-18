import { describe, expect, it } from 'vitest'
import { migrate } from './migrate.ts'

describe('migrate', () => {
  it('passes a version 1 document through unchanged', () => {
    const doc = { version: 1, datasets: [] }
    expect(migrate(doc)).toEqual({ ok: true, document: doc })
  })

  it('rejects an unknown version with a clear message', () => {
    expect(migrate({ version: 7 })).toEqual({
      ok: false,
      message: 'Unsupported document version 7. This app supports version 1.',
    })
  })

  it('rejects a document without a version', () => {
    expect(migrate({})).toEqual({ ok: false, message: 'The document has no "version" field.' })
  })

  it.each([null, [], 'text', 1])('rejects non-object input %j', (input) => {
    expect(migrate(input)).toEqual({ ok: false, message: 'The document must be a JSON object.' })
  })
})
