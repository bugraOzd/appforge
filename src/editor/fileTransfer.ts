import { registry } from '../runtime/registry.ts'
import { validateDocument, type AppDocument, type ValidationError } from '../schema/index.ts'

export const EXPORT_FILE_NAME = 'appforge-app.json'

/** The document as a readable JSON file. */
export function documentToJson(document: AppDocument): string {
  return `${JSON.stringify(document, null, 2)}\n`
}

export type ImportResult =
  { ok: true; document: AppDocument } | { ok: false; errors: ValidationError[] }

/**
 * Reads an exported app file. The JSON is migrated and validated like any
 * other document, so an import can never put a broken document in the editor.
 */
export function parseImport(text: string): ImportResult {
  let json: unknown
  try {
    json = JSON.parse(text)
  } catch (error) {
    const reason = error instanceof Error ? error.message : String(error)
    return {
      ok: false,
      errors: [{ path: '', message: `This file is not valid JSON (${reason}).` }],
    }
  }
  const result = validateDocument(json, registry)
  return result.ok ? { ok: true, document: result.document } : { ok: false, errors: result.errors }
}

/** Starts a browser download of `text` as a file. */
export function downloadText(fileName: string, text: string, type = 'application/json') {
  const url = URL.createObjectURL(new Blob([text], { type }))
  const link = Object.assign(document.createElement('a'), { href: url, download: fileName })
  document.body.append(link)
  link.click()
  link.remove()
  URL.revokeObjectURL(url)
}
