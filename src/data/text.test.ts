import { describe, expect, it } from 'vitest'
import { decode, detectEncoding, legacyEncodingFor } from './text.ts'

/** "Şişli ğ" in Windows-1254 (Turkish). */
const turkish = Uint8Array.from([0xde, 0x69, 0xfe, 0x6c, 0x69, 0x20, 0xf0])

describe('decode', () => {
  it('reads UTF-8 and drops a byte order mark', () => {
    const bytes = new TextEncoder().encode('\uFEFFŞişli')
    expect(decode(bytes)).toBe('Şişli')
  })

  it('reads Windows-1254 bytes as Turkish text', () => {
    expect(decode(turkish, 'windows-1254')).toBe('Şişli ğ')
  })
})

describe('detectEncoding', () => {
  it('keeps UTF-8 when the bytes are valid UTF-8', () => {
    expect(detectEncoding(new TextEncoder().encode('Şişli'), 'windows-1254')).toBe('utf-8')
  })

  it('falls back when the bytes are not UTF-8', () => {
    expect(detectEncoding(turkish, 'windows-1254')).toBe('windows-1254')
  })
})

describe('legacyEncodingFor', () => {
  it.each([
    ['tr-TR', 'windows-1254'],
    ['TR', 'windows-1254'],
    ['en-US', 'windows-1252'],
  ])('picks the encoding for %s', (language, expected) => {
    expect(legacyEncodingFor(language)).toBe(expected)
  })
})
