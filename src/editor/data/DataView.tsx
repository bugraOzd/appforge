import {
  Button,
  Callout,
  FormGroup,
  HTMLSelect,
  InputGroup,
  NonIdealState,
  Spinner,
  Tab,
  Tabs,
} from '@blueprintjs/core'
import { useDeferredValue, useId, useMemo, useState } from 'react'
import { columnsOf } from '../../data/columns.ts'
import { profileColumns } from '../../data/profile.ts'
import { TableWidget } from '../../runtime/widgets/table/TableWidget.tsx'
import '../../runtime/runtime.css'
import type { Dataset, Row, VariableValue } from '../../schema/index.ts'
import { useDatasetRows } from '../datasets/useDatasetStatus.ts'
import { DownloadButtons } from '../DownloadButtons.tsx'
import { useEditorSelector } from '../hooks.ts'
import { ColumnSummary } from './ColumnSummary.tsx'
import { searchRows } from '../../runtime/filter.ts'

const count = (value: number) => value.toLocaleString('en-US')

/** Every row of a dataset, to look through, search and download. It never changes the data. */
export function DataView() {
  const datasets = useEditorSelector((state) => state.document.datasets)
  const [chosen, setChosen] = useState<string | null>(null)
  const pickerId = useId()
  const dataset = datasets.find((item) => item.id === chosen) ?? datasets[0]

  return (
    <main id="af-data" className="af-data-view" aria-label="Data" tabIndex={-1}>
      {dataset === undefined ? (
        <NonIdealState
          icon="th"
          title="No datasets yet"
          description="Add a dataset in Edit mode, then look at its rows here."
        />
      ) : (
        <>
          <FormGroup label="Dataset" labelFor={pickerId} inline className="af-data-picker">
            <HTMLSelect
              id={pickerId}
              value={dataset.id}
              options={datasets.map((item) => item.id)}
              onChange={(event) => setChosen(event.currentTarget.value)}
            />
          </FormGroup>
          {/* Keyed, so search and selection start fresh for each dataset. */}
          <DatasetData key={dataset.id} dataset={dataset} />
        </>
      )}
    </main>
  )
}

function DatasetData({ dataset }: { dataset: Dataset }) {
  const { result, retry } = useDatasetRows(dataset.source)
  if (result.state === 'loading') {
    return (
      <div className="af-data-status" role="status">
        <Spinner size={16} /> Loading…
      </div>
    )
  }
  if (result.state === 'failed') {
    return (
      <Callout intent="danger" role="alert" className="af-data-status">
        {result.message}
        {result.missingFile ? (
          ' Upload it again in the Datasets panel in Edit mode.'
        ) : (
          <Button variant="minimal" icon="refresh" text="Try again" onClick={retry} />
        )}
      </Callout>
    )
  }
  return <LoadedData name={dataset.id} rows={result.rows} />
}

function LoadedData({ name, rows }: { name: string; rows: readonly Row[] }) {
  const columns = useMemo(() => columnsOf(rows), [rows])
  const [query, setQuery] = useState('')
  // Typing stays responsive on large datasets: the search runs a render behind.
  const deferredQuery = useDeferredValue(query)
  const matching = useMemo(
    () => searchRows(rows, columns, deferredQuery),
    [rows, columns, deferredQuery],
  )
  const profiles = useMemo(() => profileColumns(rows, columns), [rows, columns])
  const [selected, setSelected] = useState<VariableValue>(null)

  return (
    <>
      <div className="af-data-toolbar">
        <InputGroup
          type="search"
          leftIcon="search"
          placeholder="Search rows"
          aria-label="Search rows"
          value={query}
          onValueChange={setQuery}
        />
        <span role="status" className="af-data-count">
          {deferredQuery.trim() === ''
            ? `${count(rows.length)} rows, ${count(columns.length)} columns`
            : `${count(matching.length)} of ${count(rows.length)} rows`}
        </span>
        <DownloadButtons rows={matching} columns={columns} baseName={name} />
      </div>
      <Tabs id="af-data-tabs" renderActiveTabPanelOnly>
        <Tab
          id="rows"
          title="Rows"
          panel={
            <div className="af-data-table">
              {/* The app's own table: the same sorting, scrolling and keyboard use. */}
              <TableWidget
                props={{ dataset: name, columns }}
                rows={matching}
                unfilteredRowCount={rows.length}
                inputs={{}}
                outputs={{ selectedRow: selected }}
                reads={{}}
                write={(_slot, value) => setSelected(value)}
              />
            </div>
          }
        />
        <Tab
          id="columns"
          title="Column summary"
          panel={<ColumnSummary profiles={profiles} rowCount={rows.length} />}
        />
      </Tabs>
    </>
  )
}
