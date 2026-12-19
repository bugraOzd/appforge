import { describe, expect, it } from 'vitest'
import type { Row } from '../schema/index.ts'
import { columnsOf } from './columns.ts'

describe('columnsOf', () => {
  const rows: Row[] = [{ a: 1 }, { b: 2, a: 3 }, { c: 4 }]

  it('lists every column in first-seen order', () => {
    expect(columnsOf(rows)).toEqual(['a', 'b', 'c'])
  })

  it('looks only at the sampled rows', () => {
    expect(columnsOf(rows, 2)).toEqual(['a', 'b'])
  })
})
