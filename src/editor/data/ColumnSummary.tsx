import { HTMLTable } from '@blueprintjs/core'
import type { ColumnKind, ColumnProfile } from '../../data/profile.ts'
import { cellToText } from '../../runtime/filter.ts'

const kindLabels: Record<ColumnKind, string> = {
  number: 'Number',
  date: 'Date',
  boolean: 'Yes/no',
  text: 'Text',
  mixed: 'Mixed',
  empty: 'Empty',
}

const count = (value: number) => value.toLocaleString('en-US')

/** One line per column: what it holds, how many cells are empty or different, its range. */
export function ColumnSummary({
  profiles,
  rowCount,
}: {
  profiles: ColumnProfile[]
  rowCount: number
}) {
  return (
    <section className="af-column-summary" aria-label="Column summary">
      <p>Every column, across all {count(rowCount)} rows.</p>
      <div className="af-column-summary-scroll">
        <HTMLTable compact striped bordered>
          <thead>
            <tr>
              <th scope="col">Column</th>
              <th scope="col">Type</th>
              <th scope="col">Empty</th>
              <th scope="col">Distinct</th>
              <th scope="col">Lowest</th>
              <th scope="col">Highest</th>
            </tr>
          </thead>
          <tbody>
            {profiles.map((profile) => (
              <tr key={profile.name}>
                <th scope="row">{profile.name}</th>
                <td>{kindLabels[profile.kind]}</td>
                <td className="af-num">{count(profile.empty)}</td>
                <td className="af-num">{count(profile.distinct)}</td>
                <td>{cellToText(profile.min)}</td>
                <td>{cellToText(profile.max)}</td>
              </tr>
            ))}
          </tbody>
        </HTMLTable>
      </div>
    </section>
  )
}
