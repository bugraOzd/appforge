import { CURRENT_VERSION } from './document.ts'

export type MigrateResult = { ok: true; document: unknown } | { ok: false; message: string }

type JsonObject = Record<string, unknown>

function isObject(value: unknown): value is JsonObject {
  return typeof value === 'object' && value !== null && !Array.isArray(value)
}

/**
 * Version 1 to 2: a dataset's `source` was a CSV path string and is now a
 * typed object, so a GraphQL source can sit next to CSV. Anything that is not
 * a well-formed version 1 dataset is left alone for validation to report.
 */
function v1ToV2(doc: JsonObject): JsonObject {
  const datasets = Array.isArray(doc['datasets'])
    ? doc['datasets'].map((dataset: unknown) =>
        isObject(dataset) && typeof dataset['source'] === 'string'
          ? { ...dataset, source: { type: 'csv', url: dataset['source'] } }
          : dataset,
      )
    : doc['datasets']
  return { ...doc, version: 2, datasets }
}

/** One step per version: `steps[n]` upgrades a version n document to n + 1. */
const steps: Record<number, (doc: JsonObject) => JsonObject> = { 1: v1ToV2 }

/**
 * Upgrades an older document to the current version, one version at a time,
 * so files exported or autosaved by earlier builds keep opening. The input is
 * not modified.
 */
export function migrate(input: unknown): MigrateResult {
  if (!isObject(input)) {
    return { ok: false, message: 'The document must be a JSON object.' }
  }
  if (input['version'] === undefined) {
    return { ok: false, message: 'The document has no "version" field.' }
  }
  let doc = input
  while (doc['version'] !== CURRENT_VERSION) {
    const version = doc['version']
    const step = typeof version === 'number' ? steps[version] : undefined
    if (step === undefined) {
      return {
        ok: false,
        message: `Unsupported document version ${JSON.stringify(input['version'])}. This app supports versions 1 to ${CURRENT_VERSION}.`,
      }
    }
    doc = step(doc)
  }
  return { ok: true, document: doc }
}
