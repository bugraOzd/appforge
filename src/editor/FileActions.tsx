import { Button, Dialog, DialogBody, DialogFooter } from '@blueprintjs/core'
import { useRef, useState, type ChangeEvent } from 'react'
import { ProblemList } from '../runtime/ProblemList.tsx'
import type { ValidationError } from '../schema/index.ts'
import { documentToJson, downloadFile, EXPORT_FILE_NAME, parseImport } from './fileTransfer.ts'
import { useEditorDispatch, useEditorSelector } from './hooks.ts'
import { documentReplaced, modeChanged } from './store.ts'

interface FailedImport {
  fileName: string
  errors: readonly ValidationError[]
}

/** Export the app as JSON, or import one; a file that fails validation is listed, not loaded. */
export function FileActions() {
  const dispatch = useEditorDispatch()
  const document = useEditorSelector((state) => state.document)
  const inputRef = useRef<HTMLInputElement>(null)
  const [failed, setFailed] = useState<FailedImport | null>(null)

  async function onFileChosen(event: ChangeEvent<HTMLInputElement>) {
    const input = event.currentTarget
    const file = input.files?.[0]
    // Clear the input so choosing the same file again fires another change.
    input.value = ''
    if (!file) return
    let text: string
    try {
      text = await file.text()
    } catch {
      setFailed({
        fileName: file.name,
        errors: [{ path: '', message: 'The file could not be read.' }],
      })
      return
    }
    const result = parseImport(text)
    if (result.ok) {
      dispatch(documentReplaced(result.document))
      dispatch(modeChanged('edit'))
    } else {
      setFailed({ fileName: file.name, errors: result.errors })
    }
  }

  return (
    <>
      <Button
        variant="minimal"
        icon="export"
        text="Export"
        onClick={() => downloadFile(EXPORT_FILE_NAME, documentToJson(document), 'application/json')}
      />
      <Button
        variant="minimal"
        icon="import"
        text="Import"
        onClick={() => inputRef.current?.click()}
      />
      <input
        ref={inputRef}
        type="file"
        accept=".json,application/json"
        className="af-visually-hidden"
        aria-label="App file to import"
        tabIndex={-1}
        onChange={(event) => void onFileChosen(event)}
      />
      <Dialog
        isOpen={failed !== null}
        title="This file can't be imported"
        icon="error"
        onClose={() => setFailed(null)}
      >
        <DialogBody>
          <p>
            <strong>{failed?.fileName}</strong> has these problems. Your current app was not
            changed.
          </p>
          <ProblemList problems={failed?.errors ?? []} />
        </DialogBody>
        <DialogFooter
          actions={<Button intent="primary" text="OK" onClick={() => setFailed(null)} />}
        />
      </Dialog>
    </>
  )
}
