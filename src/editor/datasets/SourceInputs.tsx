import { Button, FormGroup, InputGroup, TextArea } from '@blueprintjs/core'
import { useId, useState, type DragEvent } from 'react'

/** Reads a chosen or dropped file's bytes. */
async function readFile(
  file: File,
  onFile: (name: string, bytes: Uint8Array) => void,
  onError: (message: string) => void,
) {
  try {
    onFile(file.name, new Uint8Array(await file.arrayBuffer()))
  } catch (error) {
    const reason = error instanceof Error ? error.message : String(error)
    onError(`Could not read ${file.name} (${reason}).`)
  }
}

const CSV_HELP =
  "Or drop the file here. It stays in this browser: an exported app holds only the file's name, never its rows."

/** A file picker that also takes a file dropped on it. CSV by default. */
export function UploadInput({
  onFile,
  onError,
  label = 'CSV file',
  accept = '.csv,.tsv,.txt,text/csv,text/plain',
  helperText = CSV_HELP,
}: {
  onFile: (name: string, bytes: Uint8Array) => void
  onError: (message: string) => void
  label?: string
  accept?: string
  helperText?: string
}) {
  const id = useId()
  const [over, setOver] = useState(false)
  const drop = (event: DragEvent) => {
    event.preventDefault()
    setOver(false)
    const file = event.dataTransfer.files[0]
    if (file) void readFile(file, onFile, onError)
  }
  return (
    <div
      className={over ? 'af-drop-zone af-drop-zone-over' : 'af-drop-zone'}
      onDragOver={(event) => {
        event.preventDefault()
        setOver(true)
      }}
      onDragLeave={() => setOver(false)}
      onDrop={drop}
    >
      <FormGroup label={label} labelFor={id} helperText={helperText}>
        <input
          id={id}
          type="file"
          accept={accept}
          onChange={(event) => {
            const file = event.currentTarget.files?.[0]
            if (file) void readFile(file, onFile, onError)
          }}
        />
      </FormGroup>
    </div>
  )
}

/** Text pasted from a spreadsheet or a CSV file. */
export function PasteInput({ onText }: { onText: (text: string) => void }) {
  const id = useId()
  const [text, setText] = useState('')
  return (
    <FormGroup
      label="Data"
      labelFor={id}
      helperText="Paste cells copied from a spreadsheet, or CSV text. The first line must hold the column names. Pasted data stays in this browser."
    >
      <TextArea
        id={id}
        className="af-dataset-query"
        fill
        rows={8}
        spellCheck={false}
        value={text}
        onChange={(event) => {
          setText(event.target.value)
          onText(event.target.value)
        }}
      />
    </FormGroup>
  )
}

/** A URL, and for JSON the path to the rows, loaded when the user asks. */
export function UrlInput({
  label,
  withPath = false,
  onLoad,
}: {
  label: string
  withPath?: boolean
  onLoad: (url: string, path: string | undefined) => void
}) {
  const urlId = useId()
  const pathId = useId()
  const [url, setUrl] = useState('')
  const [path, setPath] = useState('')
  const load = () => {
    if (url.trim() !== '') onLoad(url.trim(), path.trim() || undefined)
  }
  return (
    <form
      className="af-url-input"
      onSubmit={(event) => {
        event.preventDefault()
        load()
      }}
    >
      <FormGroup
        label={label}
        labelFor={urlId}
        helperText={
          withPath
            ? 'The server must allow requests from other sites (CORS), as public APIs usually do.'
            : undefined
        }
      >
        <InputGroup id={urlId} value={url} onValueChange={setUrl} />
      </FormGroup>
      {withPath ? (
        <FormGroup
          label="Path to the rows"
          labelFor={pathId}
          helperText="Where the list of rows is in the response, such as data.items. Leave empty when the response is the list."
        >
          <InputGroup id={pathId} value={path} onValueChange={setPath} />
        </FormGroup>
      ) : null}
      <Button type="submit" text="Load preview" disabled={url.trim() === ''} />
    </form>
  )
}
