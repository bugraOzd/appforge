import { describe, expect, it } from 'vitest'
import { parseDate, parseNumber, toCellValue } from './cells.ts'

describe('toCellValue', () => {
  it.each([
    ['4.2', 4.2],
    ['-10', -10],
    ['.5', 0.5],
    ['1e3', 1000],
    ['', null],
    ['  ', null],
    ['mb', 'mb'],
    ['2026-11-18T22:15:24.904Z', '2026-11-18T22:15:24.904Z'],
    ['us6000udh5', 'us6000udh5'],
  ])('converts %j to %j by default', (raw, expected) => {
    expect(toCellValue(raw)).toBe(expected)
  })

  it('converts numbers with a decimal comma', () => {
    expect(toCellValue('1.234,56', { decimal: ',' })).toBe(1234.56)
  })

  it('converts dates only when a date order is given', () => {
    expect(toCellValue('18.12.2026')).toBe('18.12.2026')
    expect(toCellValue('18.12.2026', { dateOrder: 'dmy' })).toBe('2026-12-18')
  })
})

describe('parseNumber', () => {
  it.each([
    ['1234.56', 1234.56],
    ['1,234.56', 1234.56],
    ['1,234,567', 1234567],
    ['+7', 7],
  ])('reads %j with a decimal point', (text, expected) => {
    expect(parseNumber(text, '.')).toBe(expected)
  })

  it.each([
    ['-45,90', -45.9],
    ['1.234,56', 1234.56],
    ['1 234,56', 1234.56],
    ['1.234.567', 1234567],
    ['12', 12],
    [',5', 0.5],
  ])('reads %j with a decimal comma', (text, expected) => {
    expect(parseNumber(text, ',')).toBe(expected)
  })

  it.each([
    ['TR33 0006 1005 1978 6457 8413 26', ','],
    ['TR330006100519786457841326', '.'],
    ['1234 5678', ','],
    ['12.34', ','],
    ['1.2.3', '.'],
    ['12,34', '.'],
    ['555-0100', '.'],
    ['', '.'],
  ] as const)('leaves %j as text with decimal %j', (text, decimal) => {
    expect(parseNumber(text, decimal)).toBeNull()
  })
})

describe('parseDate', () => {
  it.each([
    ['18.12.2026', 'dmy', '2026-12-18'],
    ['18/12/26', 'dmy', '2026-12-18'],
    ['1-2-2026', 'dmy', '2026-02-01'],
    ['12/18/2026', 'mdy', '2026-12-18'],
    ['12/18/2026 14:05', 'mdy', '2026-12-18T14:05:00Z'],
    ['2026/12/18', 'ymd', '2026-12-18'],
    ['2026.12.18 07:08:09', 'ymd', '2026-12-18T07:08:09Z'],
  ] as const)('reads %j in %s order', (text, order, expected) => {
    expect(parseDate(text, order)).toBe(expected)
  })

  it.each([
    ['31.02.2026', 'dmy'],
    ['18.13.2026', 'dmy'],
    ['18.12.2026 25:00', 'dmy'],
    ['18.12.226', 'dmy'],
    ['Grocery', 'dmy'],
    ['1.234', 'dmy'],
  ] as const)('rejects %j in %s order', (text, order) => {
    expect(parseDate(text, order)).toBeNull()
  })
})
