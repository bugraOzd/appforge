import {
  Button,
  FormGroup,
  InputGroup,
  Intent,
  SegmentedControl,
  Spinner,
  TextArea,
} from '@blueprintjs/core'
import { useId, useState, type KeyboardEvent } from 'react'
import type { Dataset, DatasetSource } from '../../schema/index.ts'
import { useEditorDispatch, useEditorSelector } from '../hooks.ts'
import { datasetSourceChanged } from '../store.ts'
import { AddDatasetDialog } from './AddDatasetDialog.tsx'
import { LOCAL_GRAPHQL_URL, defaultSource } from './sourceDefaults.ts'
import { useDatasetStatus } from './useDatasetStatus.ts'

const sourceTypes = [
  { label: 'CSV', value: 'csv' },
  { label: 'GraphQL', value: 'graphql' },
] as const

/** Where each dataset's rows come from, with a way to switch between CSV and GraphQL. */
export function DatasetsPanel() {
  const datasets = useEditorSelector((state) => state.document.datasets)
  const [adding, setAdding] = useState(false)
  return (
    <section className="af-panel af-datasets" aria-label="Datasets">
      <h2>Datasets</h2>
      {datasets.map((dataset) => (
        <DatasetSourceEditor key={dataset.id} dataset={dataset} />
      ))}
      <Button
        className="af-add-dataset-button"
        icon="add"
        size="small"
        variant="minimal"
        text="Add dataset"
        onClick={() => setAdding(true)}
      />
      <AddDatasetDialog isOpen={adding} onClose={() => setAdding(false)} />
    </section>
  )
}

/**
 * A text field that edits a local draft and commits it on blur or Enter, so
 * the editor does not refetch the dataset on every keystroke. Changes made
 * elsewhere (such as Undo) replace the draft.
 */
function useDraft(committed: string, commit: (value: string) => void) {
  const [draft, setDraft] = useState(committed)
  const [seen, setSeen] = useState(committed)
  if (seen !== committed) {
    // React's pattern for resetting state when a prop changes: during render.
    setSeen(committed)
    setDraft(committed)
  }
  const empty = draft.trim() === ''
  return {
    draft,
    empty,
    setDraft,
    apply: () => {
      if (!empty && draft !== committed) commit(draft)
    },
  }
}

function DatasetSourceEditor({ dataset }: { dataset: Dataset }) {
  const dispatch = useEditorDispatch()
  const { source } = dataset
  const id = useId()
  const change = (next: DatasetSource) =>
    dispatch(datasetSourceChanged({ id: dataset.id, source: next }))

  const url = useDraft(source.type === 'file' ? '' : source.url, (value) => {
    if (source.type !== 'file') change({ ...source, url: value.trim() })
  })
  const query = useDraft(source.type === 'graphql' ? source.query : '', (value) => {
    if (source.type === 'graphql') change({ ...source, query: value })
  })

  const applyOnEnter = (event: KeyboardEvent) => {
    if (event.key === 'Enter') url.apply()
  }

  return (
    <fieldset className="af-dataset">
      <legend>
        <code>{dataset.id}</code>
      </legend>
      <SegmentedControl
        aria-label={`Source type of ${dataset.id}`}
        size="small"
        fill
        options={[...sourceTypes]}
        value={source.type}
        onValueChange={(value) => {
          const type = value === 'graphql' ? 'graphql' : 'csv'
          if (type !== source.type) change(defaultSource(type))
        }}
      />
      {source.type === 'file' ? (
        <p className="af-dataset-file">
          File: <strong>{source.name}</strong>
        </p>
      ) : (
        <FormGroup
          label={source.type === 'csv' ? 'File URL' : 'Endpoint URL'}
          labelFor={`${id}-url`}
          intent={url.empty ? Intent.DANGER : Intent.NONE}
          helperText={url.empty ? 'Enter a URL.' : undefined}
        >
          <InputGroup
            id={`${id}-url`}
            size="small"
            value={url.draft}
            intent={url.empty ? Intent.DANGER : Intent.NONE}
            onValueChange={url.setDraft}
            onBlur={url.apply}
            onKeyDown={applyOnEnter}
          />
        </FormGroup>
      )}
      {source.type === 'graphql' ? (
        <FormGroup
          label="Query"
          labelFor={`${id}-query`}
          intent={query.empty ? Intent.DANGER : Intent.NONE}
          helperText={
            query.empty
              ? 'Enter a query.'
              : 'Its first field must return a list of rows. Applied when you leave the field.'
          }
        >
          <TextArea
            id={`${id}-query`}
            className="af-dataset-query"
            fill
            rows={6}
            spellCheck={false}
            value={query.draft}
            intent={query.empty ? Intent.DANGER : Intent.NONE}
            onChange={(event) => query.setDraft(event.target.value)}
            onBlur={query.apply}
          />
        </FormGroup>
      ) : null}
      <DatasetStatusLine source={source} />
    </fieldset>
  )
}

function DatasetStatusLine({ source }: { source: DatasetSource }) {
  const { status, retry } = useDatasetStatus(source)
  return (
    <div className="af-dataset-status" role="status">
      {status.state === 'loading' ? (
        <>
          <Spinner size={12} /> Loading…
        </>
      ) : null}
      {status.state === 'loaded'
        ? `${status.rows.toLocaleString('en-US')} rows, ${status.columns} columns`
        : null}
      {status.state === 'failed' ? (
        <>
          <span className="af-dataset-error">
            {status.message}
            {source.type === 'graphql' && source.url === LOCAL_GRAPHQL_URL
              ? ' Is the local server running? Start it with npm run server.'
              : null}
          </span>
          <Button size="small" variant="minimal" icon="refresh" text="Try again" onClick={retry} />
        </>
      ) : null}
    </div>
  )
}
