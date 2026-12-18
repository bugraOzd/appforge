import {
  Alert,
  Button,
  Callout,
  Navbar,
  NavbarGroup,
  NavbarHeading,
  SegmentedControl,
  Tooltip,
} from '@blueprintjs/core'
import { useRef, useState } from 'react'
import { ProblemList } from '../runtime/ProblemList.tsx'
import { AppRuntime } from '../runtime/AppRuntime.tsx'
import { Canvas } from './canvas/Canvas.tsx'
import { FileActions } from './FileActions.tsx'
import { redo, undo } from './history.ts'
import { useEditorDispatch, useEditorSelector } from './hooks.ts'
import { PaletteDragContext } from './paletteDrag.ts'
import { useDocumentProblems } from './problems.ts'
import { Palette } from './palette/Palette.tsx'
import { PropertyPanel } from './properties/PropertyPanel.tsx'
import { useEditorServices } from './services.ts'
import { documentReplaced, emptyDocument, modeChanged, widgetSelected } from './store.ts'
import { shortcutLabel, useUndoShortcuts } from './undoShortcuts.ts'
import { VariablesPanel } from './variables/VariablesPanel.tsx'
import './editor.css'

const modes = [
  { label: 'Edit', value: 'edit' },
  { label: 'Preview', value: 'preview' },
] as const

/** The editor: palette, canvas and property panel, or a preview of the app. */
export function Editor() {
  const dispatch = useEditorDispatch()
  const mode = useEditorSelector((state) => state.editor.mode)
  const document = useEditorSelector((state) => state.document)
  const { loader } = useEditorServices()
  const draggedTypeRef = useRef<string | null>(null)
  const [confirmingNew, setConfirmingNew] = useState(false)
  const canUndo = useEditorSelector((state) => state.history.past.length > 0)
  const canRedo = useEditorSelector((state) => state.history.future.length > 0)
  useUndoShortcuts(mode === 'edit')

  return (
    <div className="af-editor">
      <Navbar className="af-navbar">
        <NavbarGroup>
          <NavbarHeading>
            <h1>AppForge</h1>
          </NavbarHeading>
        </NavbarGroup>
        <NavbarGroup align="end">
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
            options={[...modes]}
            value={mode}
            onValueChange={(value) =>
              dispatch(modeChanged(value === 'preview' ? 'preview' : 'edit'))
            }
          />
        </NavbarGroup>
      </Navbar>
      {mode === 'edit' ? (
        <PaletteDragContext value={draggedTypeRef}>
          <div className="af-editor-body">
            <div className="af-sidebar">
              <Palette />
              <VariablesPanel />
            </div>
            <div className="af-canvas-column">
              <Problems />
              <Canvas />
            </div>
            <PropertyPanel />
          </div>
        </PaletteDragContext>
      ) : (
        // Mounted fresh on every switch, so the preview always runs the
        // current document with its variables at their defaults.
        <main className="af-preview" aria-label="Preview">
          <AppRuntime document={document} loader={loader} />
        </main>
      )}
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
