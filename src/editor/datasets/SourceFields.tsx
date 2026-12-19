import { Button, FormGroup, Intent, SegmentedControl, TextArea } from '@blueprintjs/core'
import { useId, useRef, useState } from 'react'
import type { DatasetSource } from '../../schema/index.ts'
import { useEditorServices } from '../services.ts'
import { DraftInput } from './DraftInput.tsx'
import { defaultSource } from './sourceDefaults.ts'

type SourceOf<Type extends DatasetSource['type']> = Extract<DatasetSource, { type: Type }>

const remoteTypes = [
  { label: 'CSV', value: 'csv' },
  { label: 'GraphQL', value: 'graphql' },
] as const

const needsUrl = (draft: string) => (draft.trim() === '' ? 'Enter a URL.' : null)

/**
 * A CSV URL or a GraphQL endpoint, with a switch between the bundled sample
 * CSV and the local GraphQL server that serves the same rows.
 */
export function RemoteSourceFields({
  name,
  source,
  onChange,
}: {
  name: string
  source: SourceOf<'csv'> | SourceOf<'graphql'>
  onChange: (source: DatasetSource) => void
}) {
  return (
    <>
      <SegmentedControl
        aria-label={`Source type of ${name}`}
        size="small"
        fill
        options={[...remoteTypes]}
        value={source.type}
        onValueChange={(value) => {
          const type = value === 'graphql' ? 'graphql' : 'csv'
          if (type !== source.type) onChange(defaultSource(type))
        }}
      />
      <DraftInput
        label={source.type === 'csv' ? 'File URL' : 'Endpoint URL'}
        value={source.url}
        problemOf={needsUrl}
        onCommit={(url) => onChange({ ...source, url })}
      />
      {source.type === 'graphql' ? <QueryField source={source} onChange={onChange} /> : null}
    </>
  )
}

function QueryField({
  source,
  onChange,
}: {
  source: SourceOf<'graphql'>
  onChange: (source: DatasetSource) => void
}) {
  const id = useId()
  const [draft, setDraft] = useState(source.query)
  const [seen, setSeen] = useState(source.query)
  if (seen !== source.query) {
    setSeen(source.query)
    setDraft(source.query)
  }
  const empty = draft.trim() === ''
  return (
    <FormGroup
      label="Query"
      labelFor={id}
      intent={empty ? Intent.DANGER : Intent.NONE}
      helperText={
        empty
          ? 'Enter a query.'
          : 'Its first field must return a list of rows. Applied when you leave the field.'
      }
    >
      <TextArea
        id={id}
        className="af-dataset-query"
        fill
        rows={6}
        spellCheck={false}
        value={draft}
        intent={empty ? Intent.DANGER : Intent.NONE}
        onChange={(event) => setDraft(event.target.value)}
        onBlur={() => {
          if (!empty && draft !== source.query) onChange({ ...source, query: draft })
        }}
      />
    </FormGroup>
  )
}

/** A JSON URL and the path to its rows. */
export function JsonSourceFields({
  source,
  onChange,
}: {
  source: SourceOf<'json'>
  onChange: (source: DatasetSource) => void
}) {
  return (
    <>
      <DraftInput
        label="JSON URL"
        value={source.url}
        problemOf={needsUrl}
        onCommit={(url) => onChange({ ...source, url })}
      />
      <DraftInput
        label="Path to the rows"
        value={source.path ?? ''}
        helperText="Such as data.items. Empty when the response is the list."
        onCommit={(path) =>
          onChange(
            path === ''
              ? { type: 'json', url: source.url }
              : { type: 'json', url: source.url, path },
          )
        }
      />
    </>
  )
}

/** An uploaded or pasted file, with a way to replace it (or upload it again when it is missing). */
export function FileSourceFields({
  source,
  missing,
  onChange,
}: {
  source: SourceOf<'file'>
  /** True when this browser does not have the file. */
  missing: boolean
  onChange: (source: DatasetSource) => void
}) {
  const { fileStore } = useEditorServices()
  const inputRef = useRef<HTMLInputElement>(null)
  const [problem, setProblem] = useState<string | null>(null)
  const label = missing ? 'Upload again' : 'Replace file'

  const replace = async (file: File) => {
    setProblem(null)
    try {
      const fileId = await fileStore.put(file.name, new Uint8Array(await file.arrayBuffer()))
      onChange({ ...source, fileId, name: file.name })
    } catch (error) {
      setProblem(error instanceof Error ? error.message : String(error))
    }
  }

  return (
    <div className="af-dataset-file">
      <p>
        File: <strong>{source.name}</strong>
      </p>
      <Button
        size="small"
        icon="upload"
        intent={missing ? 'primary' : 'none'}
        variant={missing ? 'solid' : 'minimal'}
        text={label}
        onClick={() => inputRef.current?.click()}
      />
      <input
        ref={inputRef}
        type="file"
        accept=".csv,.tsv,.txt,text/csv,text/plain"
        className="af-visually-hidden"
        aria-label={`${label}: ${source.name}`}
        tabIndex={-1}
        onChange={(event) => {
          const file = event.currentTarget.files?.[0]
          event.currentTarget.value = ''
          if (file) void replace(file)
        }}
      />
      {problem ? (
        <p className="af-dataset-error" role="alert">
          {problem}
        </p>
      ) : null}
    </div>
  )
}
