import {
  Alert,
  Button,
  Callout,
  Icon,
  Navbar,
  NavbarGroup,
  NavbarHeading,
  SegmentedControl,
  Tooltip,
} from '@blueprintjs/core'
import { useRef, useState, type ReactNode } from 'react'
import { ProblemList } from '../runtime/ProblemList.tsx'
import { AppRuntime } from '../runtime/AppRuntime.tsx'
import { Canvas } from './canvas/Canvas.tsx'
import { DataView } from './data/DataView.tsx'
import { DatasetsPanel } from './datasets/DatasetsPanel.tsx'
import { FileActions } from './FileActions.tsx'
import { redo, undo } from './history.ts'
import { useEditorDispatch, useEditorSelector } from './hooks.ts'
import { PaletteDragContext } from './paletteDrag.ts'
import type { StartupNotice as StartupNoticeData } from './persistence.ts'
import { useDocumentProblems } from './problems.ts'
import { Palette } from './palette/Palette.tsx'
import { PropertyPanel } from './properties/PropertyPanel.tsx'
import { useEditorServices } from './services.ts'
import {
  documentReplaced,
  emptyDocument,
  modeChanged,
  widgetSelected,
  type EditorMode,
} from './store.ts'
import { StartupNotice } from './StartupNotice.tsx'
import { shortcutLabel, useUndoShortcuts } from './undoShortcuts.ts'
import { useAutosave } from './useAutosave.ts'
import { VariablesPanel } from './variables/VariablesPanel.tsx'
import './editor.css'

const modes = [
  { label: 'Edit', value: 'edit' },
  { label: 'Preview', value: 'preview' },
  { label: 'Data', value: 'data' },
] as const satisfies readonly { label: string; value: EditorMode }[]

const skipTargets: Record<EditorMode, { href: string; label: string }> = {
  edit: { href: '#af-canvas', label: 'Skip to canvas' },
  preview: { href: '#af-preview', label: 'Skip to app' },
  data: { href: '#af-data', label: 'Skip to data' },
}

function isMode(value: string): value is EditorMode {
  return modes.some((mode) => mode.value === value)
}

interface EditorProps {
  /** Shown once at the top, e.g. when the autosaved app could not be opened. */
  startupNotice?: StartupNoticeData | null
  onDismissNotice?: () => void
  /** Shown at the end of the toolbar, in the build with accounts. */
  accountMenu?: ReactNode
}

/** The editor: palette, canvas and property panel, or a preview of the app. */
export function Editor({
  startupNotice = null,
  onDismissNotice = () => {},
  accountMenu,
}: EditorProps) {
  const dispatch = useEditorDispatch()
  const mode = useEditorSelector((state) => state.editor.mode)
  const document = useEditorSelector((state) => state.document)
  const { loader } = useEditorServices()
  const draggedTypeRef = useRef<string | null>(null)
  const [confirmingNew, setConfirmingNew] = useState(false)
  const canUndo = useEditorSelector((state) => state.history.past.length > 0)
  const canRedo = useEditorSelector((state) => state.history.future.length > 0)
  useUndoShortcuts(mode === 'edit')
  useAutosave()

  return (
    <div className="af-editor">
      <a className="af-skip-link" href={skipTargets[mode].href}>
        {skipTargets[mode].label}
      </a>
      <header>
        <Navbar className="af-navbar">
          <NavbarGroup>
            <NavbarHeading>
              <h1>AppForge</h1>
            </NavbarHeading>
          </NavbarGroup>
          <NavbarGroup align="end">
            <SaveStatus />
            <Tooltip content={`Undo (${shortcutLabel('undo')})`} disabled={!canUndo}>
              <Button
                variant="minimal"
                icon="undo"
                aria-label="Undo"
                disabled={!canUndo || mode !== 'edit'}
                onClick={() => dispatch(undo())}
              />
            </Tooltip>
            <Tooltip content={`Redo (${shortcutLabel('redo')})`} disabled={!canRedo}>
              <Button
                variant="minimal"
                icon="redo"
                aria-label="Redo"
                disabled={!canRedo || mode !== 'edit'}
                onClick={() => dispatch(redo())}
              />
            </Tooltip>
            <FileActions />
            <Button
              className="af-new-app"
              variant="minimal"
              icon="document"
              text="New app"
              onClick={() => setConfirmingNew(true)}
            />
            <SegmentedControl
              aria-label="Mode"
              options={[...modes]}
              value={mode}
              onValueChange={(value) => dispatch(modeChanged(isMode(value) ? value : 'edit'))}
            />
            {accountMenu}
          </NavbarGroup>
        </Navbar>
      </header>
      {startupNotice ? <StartupNotice notice={startupNotice} onDismiss={onDismissNotice} /> : null}
      {mode === 'edit' ? (
        <PaletteDragContext value={draggedTypeRef}>
          <main className="af-editor-body" aria-label="Editor">
            <div className="af-sidebar">
              <Palette />
              <VariablesPanel />
              <DatasetsPanel />
            </div>
            <div className="af-canvas-column">
              <Problems />
              <Canvas />
            </div>
            <PropertyPanel />
          </main>
        </PaletteDragContext>
      ) : null}
      {mode === 'preview' ? (
        // Mounted fresh on every switch, so the preview always runs the
        // current document with its variables at their defaults.
        <main id="af-preview" className="af-preview" aria-label="Preview" tabIndex={-1}>
          <AppRuntime document={document} loader={loader} />
        </main>
      ) : null}
      {mode === 'data' ? <DataView /> : null}
      <Alert
        isOpen={confirmingNew}
        intent="danger"
        icon="document"
        confirmButtonText="Start new app"
        cancelButtonText="Cancel"
        canEscapeKeyCancel
        onConfirm={() => {
          dispatch(documentReplaced(emptyDocument(document.datasets)))
          dispatch(modeChanged('edit'))
          setConfirmingNew(false)
        }}
        onCancel={() => setConfirmingNew(false)}
      >
        <p>
          <strong>Start a new app?</strong>
        </p>
        <p>
          This removes all widgets and variables. You can bring them back with Undo (
          {shortcutLabel('undo')}).
        </p>
      </Alert>
    </div>
  )
}

/** Whether the latest changes are saved in this browser. */
function SaveStatus() {
  const save = useEditorSelector((state) => state.editor.save)
  return (
    <span className="af-save-status" role="status">
      {save.status === 'saved' ? 'Saved in this browser' : null}
      {save.status === 'pending' ? 'Saving…' : null}
      {save.status === 'off' ? 'Autosave off' : null}
      {save.status === 'error' ? (
        <>
          <Icon icon="warning-sign" intent="warning" /> Not saved: {save.reason}
        </>
      ) : null}
    </span>
  )
}

/** Plain-language problems in the document; each links to the widget it is about. */
function Problems() {
  const dispatch = useEditorDispatch()
  const problems = useDocumentProblems()
  if (problems.length === 0) return null
  return (
    <Callout
      intent="warning"
      className="af-problems-callout"
      title={
        problems.length === 1 ? '1 problem in this app' : `${problems.length} problems in this app`
      }
    >
      <ProblemList problems={problems} onSelectWidget={(id) => dispatch(widgetSelected(id))} />
    </Callout>
  )
}
