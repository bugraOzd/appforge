import { useMemo } from 'react'
import { registry } from '../runtime/registry.ts'
import { validateDocument, type ValidationError } from '../schema/index.ts'
import { useEditorSelector } from './hooks.ts'

const NO_PROBLEMS: readonly ValidationError[] = []

/** Validation problems of the document being edited, in plain language. */
export function useDocumentProblems(): readonly ValidationError[] {
  const document = useEditorSelector((state) => state.document)
  return useMemo(() => {
    const result = validateDocument(document, registry)
    return result.ok ? NO_PROBLEMS : result.errors
  }, [document])
}
