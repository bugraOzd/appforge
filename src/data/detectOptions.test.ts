import { describe, expect, it } from 'vitest'
import { detectCsvOptions, detectOptions } from './detectOptions.ts'

describe('detectOptions', () => {
  it('reads a plain comma file as the default', () => {
    expect(detectOptions('time,mag,place\n2026-11-18T22:15:24Z,4.2,"Near A, B"\n')).toEqual({
      delimiter: ',',
    })
  })

  it('finds title lines, semicolons, decimal commas and day-first dates', () => {
    const text = [
      'Account statement',
      'Period: 01.12.2026 - 18.12.2026',
      '',
      'Date;Description;Amount',
      '01.12.2026;Grocery store;-45,90',
      '13.12.2026;Salary;2.500,00',
    ].join('\n')
    expect(detectOptions(text)).toEqual({
      delimiter: ';',
      skipLines: 3,
      decimal: ',',
      dateOrder: 'dmy',
    })
  })

  it('finds tabs and month-first dates', () => {
    expect(detectOptions('date\tamount\n12/18/2026\t4.50\n01/02/2026\t1.25\n')).toEqual({
      delimiter: '\t',
      dateOrder: 'mdy',
    })
  })

  it('reads dotted dates as day first when nothing else tells', () => {
    expect(detectOptions('date|n\n01.02.2026|1\n03.04.2026|2\n')).toEqual({
      delimiter: '|',
      dateOrder: 'dmy',
    })
  })

  it('leaves an ambiguous slash date for the user to choose', () => {
    expect(detectOptions('date,n\n01/02/2026,1\n03/04/2026,2\n')).toEqual({ delimiter: ',' })
  })

  it('asks for year-first conversion only when dates are not already ISO', () => {
    expect(detectOptions('date,n\n2026/12/18,1\n')).toEqual({ delimiter: ',', dateOrder: 'ymd' })
    expect(detectOptions('date,n\n2026-12-18,1\n')).toEqual({ delimiter: ',' })
  })

  it('guesses nothing for a single column', () => {
    expect(detectOptions('name\nAda\nGrace\n')).toEqual({})
  })
})

describe('detectCsvOptions', () => {
  it('adds the encoding when the bytes are not UTF-8', () => {
    // "Ad;Tutar\nŞ;1,5\n" in Windows-1254.
    const bytes = Uint8Array.from('Ad;Tutar\n\xde;1,5\n', (c) => c.charCodeAt(0))
    expect(detectCsvOptions(bytes, 'windows-1254')).toEqual({
      delimiter: ';',
      decimal: ',',
      encoding: 'windows-1254',
    })
  })

  it('leaves the encoding out for UTF-8', () => {
    const bytes = new TextEncoder().encode('Ad;Tutar\nŞ;1,5\n')
    expect(detectCsvOptions(bytes, 'windows-1254')).toEqual({ delimiter: ';', decimal: ',' })
  })
})
