import { describe, expect, it } from 'vitest'
import { fixtureDocument } from '../runtime/testFixtures.ts'
import { documentToJson, parseImport } from './fileTransfer.ts'

describe('export and import', () => {
  it('round-trips a document', () => {
    const document = fixtureDocument()
    const json = documentToJson(document)
    expect(json).toContain('\n  "version": 4,')
    expect(parseImport(json)).toEqual({ ok: true, document })
  })

  it('explains a file that is not JSON', () => {
    const result = parseImport('{ not json')
    expect(result.ok).toBe(false)
    if (result.ok) return
    expect(result.errors).toHaveLength(1)
    expect(result.errors[0]?.message).toMatch(/^This file is not valid JSON \(.+\)\.$/)
  })

  it('lists every problem of an invalid document in plain language', () => {
    const document = fixtureDocument()
    document.widgets[1]!.filters = [{ variable: 'missing', field: 'magType', op: 'equals' }]
    document.layout.pop()
    const result = parseImport(JSON.stringify(document))
    if (result.ok) throw new Error('Expected errors')
    expect(result.errors.map((error) => error.message)).toEqual([
      'Table "table": filter 1 uses the variable "missing", which does not exist.',
      'Detail "detail": it has no place on the canvas.',
    ])
  })

  it('rejects documents of an unknown version', () => {
    const result = parseImport(JSON.stringify({ ...fixtureDocument(), version: 9 }))
    if (result.ok) throw new Error('Expected errors')
    expect(result.errors[0]?.message).toBe(
      'Unsupported document version 9. This app supports versions 1 to 4.',
    )
  })
})
