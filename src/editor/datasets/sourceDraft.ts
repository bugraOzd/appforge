import type { ParseOptions } from '../../schema/index.ts'

/** Drops fields that are unset, so a source's options hold only real choices. */
export function cleanOptions(options: ParseOptions): ParseOptions | undefined {
  const entries = Object.entries(options).filter(([, value]) => value !== undefined)
  return entries.length === 0 ? undefined : (Object.fromEntries(entries) as ParseOptions)
}
