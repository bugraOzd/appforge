import { describe, expect, it } from 'vitest'
import { rangeToText, textToRange } from './rangeValue.ts'

describe('textToRange', () => {
  it('reads numbers and leaves an empty end open', () => {
    expect(textToRange({ from: '2.5', to: '' }, 'number')).toEqual({ from: 2.5, to: null })
    expect(textToRange({ from: ' ', to: '-3' }, 'number')).toEqual({ from: null, to: -3 })
  })

  it('reads ISO dates', () => {
    expect(textToRange({ from: '2026-11-01', to: '2026-11-30' }, 'date')).toEqual({
      from: '2026-11-01',
      to: '2026-11-30',
    })
  })

  it('is null when both ends are empty or unreadable', () => {
    expect(textToRange({ from: '', to: '' }, 'number')).toBeNull()
    expect(textToRange({ from: 'abc', to: '' }, 'number')).toBeNull()
    expect(textToRange({ from: '01.11.2026', to: '' }, 'date')).toBeNull()
  })
})

describe('rangeToText', () => {
  it('shows a range and shows empty inputs for anything else', () => {
    expect(rangeToText({ from: 1, to: null })).toEqual({ from: '1', to: '' })
    expect(rangeToText(null)).toEqual({ from: '', to: '' })
    expect(rangeToText('text')).toEqual({ from: '', to: '' })
  })
})
