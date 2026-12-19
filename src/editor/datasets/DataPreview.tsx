import { Callout, HTMLTable, Spinner } from '@blueprintjs/core'
import { columnsOf } from '../../data/columns.ts'
import { cellToText } from '../../runtime/filter.ts'
import type { Row } from '../../schema/index.ts'

export type PreviewState =
  | { state: 'empty' }
  | { state: 'loading' }
  | { state: 'ready'; rows: Row[] }
  | { state: 'failed'; message: string }

const PREVIEW_ROWS = 5
/** Rows looked at for column names, so a large dataset previews quickly. */
const COLUMN_SAMPLE = 100

/** The first rows as the app will read them, so the user can check the settings. */
export function DataPreview({ preview }: { preview: PreviewState }) {
  if (preview.state === 'empty') return null
  if (preview.state === 'loading') {
    return (
      <div className="af-data-preview" role="status">
        <Spinner size={16} /> Loading…
      </div>
    )
  }
  if (preview.state === 'failed') {
    return (
      <Callout intent="danger" className="af-data-preview" role="alert">
        {preview.message}
      </Callout>
    )
  }
  const { rows } = preview
  const columns = columnsOf(rows, COLUMN_SAMPLE)
  return (
    <section className="af-data-preview" aria-label="Preview">
      <p role="status">
        {rows.length.toLocaleString('en-US')} rows, {columns.length} columns
        {rows.length > PREVIEW_ROWS ? `. The first ${PREVIEW_ROWS}:` : null}
      </p>
      <div className="af-data-preview-scroll">
        <HTMLTable compact striped bordered>
          <thead>
            <tr>
              {columns.map((column) => (
                <th key={column} scope="col">
                  {column}
                </th>
              ))}
            </tr>
          </thead>
          <tbody>
            {rows.slice(0, PREVIEW_ROWS).map((row, index) => (
              <tr key={index}>
                {columns.map((column) => (
                  <td key={column} className={typeof row[column] === 'number' ? 'af-num' : ''}>
                    {cellToText(row[column])}
                  </td>
                ))}
              </tr>
            ))}
          </tbody>
        </HTMLTable>
      </div>
    </section>
  )
}
