import { Callout, Checkbox, FormGroup, NumericInput } from '@blueprintjs/core'
import { useId, useState } from 'react'
import {
  DEFAULT_MIN_COLUMN_GAP,
  extractTable,
  type ExtractOptions,
} from '../../data/pdf/extractTable.ts'
import { gridToCsv } from '../../data/pdf/gridToCsv.ts'
import type { PdfText } from '../../data/pdf/readPdf.ts'
import { useEditorServices } from '../services.ts'
import type { PreviewState } from './DataPreview.tsx'
import { UploadInput } from './SourceInputs.tsx'

interface Settings {
  from: number
  to: number
  minColumnGap: number
  joinWrappedLines: boolean
}

function message(error: unknown): string {
  return error instanceof Error ? error.message : String(error)
}

/**
 * The table in a PDF as CSV bytes, or why there is none. The CSV then goes
 * through the same reading settings and preview as an uploaded CSV file.
 */
function convert(text: PdfText, settings: Settings): Uint8Array | string {
  const options: ExtractOptions = {
    pages: { from: settings.from, to: settings.to },
    minColumnGap: settings.minColumnGap,
    joinWrappedLines: settings.joinWrappedLines,
  }
  const rows = extractTable(text.items, options)
  if (rows.length === 0) return 'There is no text on the chosen pages.'
  return new TextEncoder().encode(gridToCsv(rows))
}

/**
 * Picks a PDF, reads its text on this device and turns it into CSV. Changing
 * a setting converts again from the text already read.
 */
export function PdfInput({
  onCsv,
  onStatus,
}: {
  /** The converted table, as CSV bytes, and the PDF's file name. */
  onCsv: (name: string, bytes: Uint8Array) => void
  /** Reading or failing, before there is a table to preview. */
  onStatus: (status: PreviewState) => void
}) {
  const { readPdf } = useEditorServices()
  const [pdf, setPdf] = useState<{ name: string; text: PdfText } | null>(null)
  const [settings, setSettings] = useState<Settings | null>(null)

  const apply = (name: string, text: PdfText, next: Settings) => {
    setSettings(next)
    const result = convert(text, next)
    if (typeof result === 'string') onStatus({ state: 'failed', message: result })
    else onCsv(name, result)
  }

  const read = async (name: string, bytes: Uint8Array) => {
    setPdf(null)
    setSettings(null)
    onStatus({ state: 'loading' })
    try {
      const text = await readPdf(bytes)
      setPdf({ name, text })
      apply(name, text, {
        from: 1,
        to: text.pageCount,
        minColumnGap: DEFAULT_MIN_COLUMN_GAP,
        joinWrappedLines: true,
      })
    } catch (error) {
      onStatus({ state: 'failed', message: message(error) })
    }
  }

  return (
    <>
      <Callout intent="primary" icon="lock" className="af-add-dataset-notice">
        The PDF is read on this device and never uploaded. Only PDFs with selectable text work;
        scanned pages cannot be converted.
      </Callout>
      <UploadInput
        label="PDF file"
        accept=".pdf,application/pdf"
        helperText="Or drop the file here. Its table becomes a dataset, or a CSV or Excel file to download."
        onFile={(name, bytes) => void read(name, bytes)}
        onError={(error) => onStatus({ state: 'failed', message: error })}
      />
      {pdf && settings ? (
        <PdfSettingsForm
          pageCount={pdf.text.pageCount}
          settings={settings}
          onChange={(next) => apply(pdf.name, pdf.text, next)}
        />
      ) : null}
    </>
  )
}

function PdfSettingsForm({
  pageCount,
  settings,
  onChange,
}: {
  pageCount: number
  settings: Settings
  onChange: (settings: Settings) => void
}) {
  const fromId = useId()
  const toId = useId()
  const gapId = useId()
  const whole = (value: number, min: number, max: number) =>
    Math.min(max, Math.max(min, Math.round(Number.isFinite(value) ? value : min)))

  return (
    <div className="af-parse-options" role="group" aria-label="Reading the PDF">
      {pageCount > 1 ? (
        <>
          <FormGroup label="From page" labelFor={fromId}>
            <NumericInput
              id={fromId}
              fill
              min={1}
              max={settings.to}
              minorStepSize={null}
              value={settings.from}
              onValueChange={(value) =>
                onChange({ ...settings, from: whole(value, 1, settings.to) })
              }
            />
          </FormGroup>
          <FormGroup label="To page" labelFor={toId}>
            <NumericInput
              id={toId}
              fill
              min={settings.from}
              max={pageCount}
              minorStepSize={null}
              value={settings.to}
              onValueChange={(value) =>
                onChange({ ...settings, to: whole(value, settings.from, pageCount) })
              }
            />
          </FormGroup>
        </>
      ) : null}
      <FormGroup
        label="Column gap"
        labelFor={gapId}
        helperText="In points. Raise it when one column splits in two; lower it when two columns merge."
      >
        <NumericInput
          id={gapId}
          fill
          min={1}
          max={100}
          minorStepSize={null}
          value={settings.minColumnGap}
          onValueChange={(value) => onChange({ ...settings, minColumnGap: whole(value, 1, 100) })}
        />
      </FormGroup>
      <Checkbox
        label="Join wrapped lines to the row above"
        checked={settings.joinWrappedLines}
        onChange={(event) =>
          onChange({ ...settings, joinWrappedLines: event.currentTarget.checked })
        }
      />
    </div>
  )
}
