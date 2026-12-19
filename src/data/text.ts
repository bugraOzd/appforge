import type { ParseOptions } from '../schema/index.ts'

export type Encoding = NonNullable<ParseOptions['encoding']>

/** Turns a file's bytes into text. A UTF-8 byte order mark is removed. */
export function decode(bytes: ArrayBuffer | Uint8Array, encoding: Encoding = 'utf-8'): string {
  return new TextDecoder(encoding).decode(bytes)
}

/**
 * Guesses a file's encoding: UTF-8 when its bytes are valid UTF-8, otherwise
 * `fallback`, the single-byte encoding the user's language most likely uses.
 */
export function detectEncoding(bytes: ArrayBuffer | Uint8Array, fallback: Encoding): Encoding {
  try {
    new TextDecoder('utf-8', { fatal: true }).decode(bytes)
    return 'utf-8'
  } catch {
    return fallback
  }
}

/** The single-byte encoding that spreadsheets in a language usually save CSV files in. */
export function legacyEncodingFor(language: string): Encoding {
  return language.toLowerCase().startsWith('tr') ? 'windows-1254' : 'windows-1252'
}
