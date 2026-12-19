import { Button, ButtonGroup } from '@blueprintjs/core'
import { rowsToCsv } from '../data/export/toCsv.ts'
import { rowsToXlsx, XLSX_TYPE } from '../data/export/toXlsx.ts'
import type { Row } from '../schema/index.ts'
import { downloadFile } from './fileTransfer.ts'

/** Saves rows as a CSV or Excel file on this device. Nothing is uploaded. */
export function DownloadButtons({
  rows,
  columns,
  baseName,
}: {
  rows: readonly Row[]
  columns: readonly string[]
  /** The file name without its extension. */
  baseName: string
}) {
  return (
    <ButtonGroup className="af-download-buttons">
      <Button
        icon="download"
        text="Download CSV"
        onClick={() =>
          downloadFile(`${baseName}.csv`, rowsToCsv(rows, columns), 'text/csv;charset=utf-8')
        }
      />
      <Button
        icon="th-derived"
        text="Download Excel"
        onClick={() =>
          downloadFile(`${baseName}.xlsx`, rowsToXlsx(rows, columns, baseName), XLSX_TYPE)
        }
      />
    </ButtonGroup>
  )
}
