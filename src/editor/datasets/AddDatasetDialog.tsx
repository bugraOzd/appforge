import {
  Button,
  Callout,
  Dialog,
  DialogBody,
  DialogFooter,
  FormGroup,
  InputGroup,
  Intent,
  Tab,
  Tabs,
} from '@blueprintjs/core'
import { useEffect, useId, useMemo, useState } from 'react'
import { columnsOf } from '../../data/columns.ts'
import { resolveUrl } from '../../data/csv.ts'
import { detectCsvOptions } from '../../data/detectOptions.ts'
import { parseCsvBytes } from '../../data/parseCsv.ts'
import { legacyEncodingFor } from '../../data/text.ts'
import type { DatasetSource, ParseOptions } from '../../schema/index.ts'
import { DownloadButtons } from '../DownloadButtons.tsx'
import { useEditorDispatch, useEditorSelector } from '../hooks.ts'
import { useEditorServices } from '../services.ts'
import { datasetAdded } from '../store.ts'
import { datasetIdFrom, datasetNameProblem } from './datasetRefs.ts'
import { DataPreview, type PreviewState } from './DataPreview.tsx'
import { ParseOptionsForm } from './ParseOptionsForm.tsx'
import { PdfInput } from './PdfInput.tsx'
import { PasteInput, UploadInput, UrlInput } from './SourceInputs.tsx'
import { cleanOptions } from './sourceDraft.ts'

type SourceTab = 'upload' | 'paste' | 'pdf' | 'csv' | 'json'

/** CSV bytes waiting to be added, from a file, pasted text, a converted PDF or a URL. */
interface CsvInput {
  from: 'upload' | 'paste' | 'pdf' | 'url'
  /** File name (for a PDF, the PDF's), "Pasted data", or the URL. */
  name: string
  bytes: Uint8Array
}

const PASTED_NAME = 'Pasted data'

function message(error: unknown): string {
  return error instanceof Error ? error.message : String(error)
}

/** "Statement.pdf" → "Statement" */
function baseName(fileName: string): string {
  return fileName.replace(/\.[a-z0-9]{1,5}$/i, '') || 'data'
}

/** Whether uploaded files outlive the page, as the file store reports it. */
function useFilesPersist(): boolean {
  const { fileStore } = useEditorServices()
  const [persistent, setPersistent] = useState(true)
  useEffect(() => {
    let cancelled = false
    void fileStore.isPersistent().then((value) => {
      if (!cancelled) setPersistent(value)
    })
    return () => {
      cancelled = true
    }
  }, [fileStore])
  return persistent
}

/** Adds a dataset from an uploaded file, pasted text, a CSV URL or a JSON URL. */
export function AddDatasetDialog({ isOpen, onClose }: { isOpen: boolean; onClose: () => void }) {
  return (
    <Dialog isOpen={isOpen} onClose={onClose} title="Add dataset" className="af-add-dataset">
      {/* Mounted only while open, so every opening starts empty. */}
      {isOpen ? <AddDatasetForm onDone={onClose} /> : null}
    </Dialog>
  )
}

function AddDatasetForm({ onDone }: { onDone: () => void }) {
  const document = useEditorSelector((state) => state.document)
  const dispatch = useEditorDispatch()
  const { fileStore, loader } = useEditorServices()
  const filesPersist = useFilesPersist()
  const nameId = useId()

  const [tab, setTab] = useState<SourceTab>('upload')
  const [csv, setCsv] = useState<CsvInput | null>(null)
  /** Loading or failure before there is CSV to preview: a URL being fetched, a file that cannot be read. */
  const [pending, setPending] = useState<PreviewState | null>(null)
  const [options, setOptions] = useState<ParseOptions>({})
  const [json, setJson] = useState<{ url: string; path?: string; load: PreviewState } | null>(null)
  const [name, setName] = useState('')
  const [nameEdited, setNameEdited] = useState(false)
  const [saving, setSaving] = useState(false)
  const [saveError, setSaveError] = useState<string | null>(null)

  const suggestName = (from: string) => {
    if (!nameEdited) setName(datasetIdFrom(from, document))
  }

  const takeCsv = (input: CsvInput) => {
    setPending(null)
    setCsv(input)
    setOptions(detectCsvOptions(input.bytes, legacyEncodingFor(navigator.language)))
    suggestName(input.name)
  }

  const switchTab = (next: SourceTab) => {
    setTab(next)
    setCsv(null)
    setPending(null)
    setJson(null)
    setOptions({})
    setSaveError(null)
    if (!nameEdited) setName('')
  }

  const loadCsvUrl = async (url: string) => {
    setCsv(null)
    setPending({ state: 'loading' })
    const resolved = resolveUrl(url, import.meta.env.BASE_URL)
    try {
      const response = await fetch(resolved)
      if (!response.ok) throw new Error(`Could not load ${resolved}: HTTP ${response.status}`)
      takeCsv({ from: 'url', name: url, bytes: new Uint8Array(await response.arrayBuffer()) })
    } catch (error) {
      setPending({ state: 'failed', message: message(error) })
    }
  }

  const loadJson = async (url: string, path: string | undefined) => {
    setJson({ url, path, load: { state: 'loading' } })
    suggestName(url)
    try {
      const rows = await loader(path ? { type: 'json', url, path } : { type: 'json', url })
      setJson({ url, path, load: { state: 'ready', rows } })
    } catch (error) {
      setJson({ url, path, load: { state: 'failed', message: message(error) } })
    }
  }

  const csvPreview = useMemo((): PreviewState | null => {
    if (csv === null) return null
    try {
      return { state: 'ready', rows: parseCsvBytes(csv.bytes, options) }
    } catch (error) {
      return { state: 'failed', message: message(error) }
    }
  }, [csv, options])

  const preview: PreviewState =
    tab === 'json'
      ? (json?.load ?? { state: 'empty' })
      : (csvPreview ?? pending ?? { state: 'empty' })
  const nameProblem = datasetNameProblem(document, name)
  const canAdd = preview.state === 'ready' && nameProblem === null && !saving

  const buildSource = async (): Promise<DatasetSource> => {
    if (tab === 'json' && json) {
      return json.path
        ? { type: 'json', url: json.url, path: json.path }
        : { type: 'json', url: json.url }
    }
    if (csv === null) throw new Error('Nothing to add yet.')
    const cleaned = cleanOptions(options)
    const withOptions = cleaned ? { options: cleaned } : {}
    if (csv.from === 'url') return { type: 'csv', url: csv.name, ...withOptions }
    // A converted PDF is kept as the CSV it became; the PDF itself is not stored.
    const fileName = csv.from === 'pdf' ? `${baseName(csv.name)}.csv` : csv.name
    const fileId = await fileStore.put(fileName, csv.bytes)
    return { type: 'file', fileId, name: fileName, ...withOptions }
  }

  const add = async () => {
    setSaving(true)
    setSaveError(null)
    try {
      dispatch(datasetAdded({ id: name.trim(), source: await buildSource() }))
      onDone()
    } catch (error) {
      setSaveError(message(error))
      setSaving(false)
    }
  }

  const localNotice = filesPersist ? null : (
    <Callout intent="warning" className="af-add-dataset-notice">
      This browser does not let the page keep files, so this data lasts only until you close the
      page.
    </Callout>
  )

  return (
    <>
      <DialogBody>
        <Tabs
          id="af-add-dataset-source"
          selectedTabId={tab}
          renderActiveTabPanelOnly
          onChange={(next) => switchTab(next as SourceTab)}
        >
          <Tab
            id="upload"
            title="Upload file"
            panel={
              <>
                {localNotice}
                <UploadInput
                  onFile={(fileName, bytes) => takeCsv({ from: 'upload', name: fileName, bytes })}
                  onError={(error) => {
                    setCsv(null)
                    setPending({ state: 'failed', message: error })
                  }}
                />
              </>
            }
          />
          <Tab
            id="paste"
            title="Paste"
            panel={
              <>
                {localNotice}
                <PasteInput
                  onText={(text) =>
                    text.trim() === ''
                      ? setCsv(null)
                      : takeCsv({
                          from: 'paste',
                          name: PASTED_NAME,
                          bytes: new TextEncoder().encode(text),
                        })
                  }
                />
              </>
            }
          />
          <Tab
            id="pdf"
            title="From PDF"
            panel={
              <>
                {localNotice}
                <PdfInput
                  onCsv={(fileName, bytes) => takeCsv({ from: 'pdf', name: fileName, bytes })}
                  onStatus={(status) => {
                    setCsv(null)
                    setPending(status)
                  }}
                />
              </>
            }
          />
          <Tab
            id="csv"
            title="CSV URL"
            panel={<UrlInput label="CSV file URL" onLoad={(url) => void loadCsvUrl(url)} />}
          />
          <Tab
            id="json"
            title="JSON URL"
            panel={
              <UrlInput
                label="JSON URL"
                withPath
                onLoad={(url, path) => void loadJson(url, path)}
              />
            }
          />
        </Tabs>

        {csv !== null ? (
          <ParseOptionsForm
            options={options}
            onChange={setOptions}
            showEncoding={csv.from === 'upload' || csv.from === 'url'}
          />
        ) : null}
        <DataPreview preview={preview} />
        {csv?.from === 'pdf' && preview.state === 'ready' ? (
          <DownloadButtons
            rows={preview.rows}
            columns={columnsOf(preview.rows)}
            baseName={baseName(csv.name)}
          />
        ) : null}

        {preview.state === 'ready' ? (
          <FormGroup
            label="Dataset name"
            labelFor={nameId}
            intent={nameProblem ? Intent.DANGER : Intent.NONE}
            helperText={nameProblem ?? 'Widgets pick their dataset by this name.'}
          >
            <InputGroup
              id={nameId}
              value={name}
              intent={nameProblem ? Intent.DANGER : Intent.NONE}
              onValueChange={(value) => {
                setName(value)
                setNameEdited(true)
              }}
            />
          </FormGroup>
        ) : null}
        {saveError ? (
          <Callout intent="danger" role="alert">
            {saveError}
          </Callout>
        ) : null}
      </DialogBody>
      <DialogFooter
        actions={
          <>
            <Button text="Cancel" onClick={onDone} />
            <Button
              intent="primary"
              text="Add dataset"
              disabled={!canAdd}
              loading={saving}
              onClick={() => void add()}
            />
          </>
        }
      />
    </>
  )
}
