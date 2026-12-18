import { CURRENT_VERSION } from './document.ts'

export type MigrateResult = { ok: true; document: unknown } | { ok: false; message: string }

/**
 * Upgrades an older document to the current version. Version 1 is the only
 * version so far, so this only checks the version field. Add one step per
 * future version here.
 */
export function migrate(input: unknown): MigrateResult {
  if (typeof input !== 'object' || input === null || Array.isArray(input)) {
    return { ok: false, message: 'The document must be a JSON object.' }
  }
  const version: unknown = (input as { version?: unknown }).version
  if (version === undefined) {
    return { ok: false, message: 'The document has no "version" field.' }
  }
  if (version === CURRENT_VERSION) {
    return { ok: true, document: input }
  }
  return {
    ok: false,
    message: `Unsupported document version ${JSON.stringify(version)}. This app supports version ${CURRENT_VERSION}.`,
  }
}
