import { Navbar, NavbarGroup, NavbarHeading, SegmentedControl } from '@blueprintjs/core'
import { useRef } from 'react'
import { AppRuntime } from '../runtime/AppRuntime.tsx'
import { Canvas } from './canvas/Canvas.tsx'
import { useEditorDispatch, useEditorSelector } from './hooks.ts'
import { PaletteDragContext } from './paletteDrag.ts'
import { Palette } from './palette/Palette.tsx'
import { PropertyPanel } from './properties/PropertyPanel.tsx'
import { useEditorServices } from './services.ts'
import { modeChanged } from './store.ts'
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

  return (
    <div className="af-editor">
      <Navbar className="af-navbar">
        <NavbarGroup>
          <NavbarHeading>
            <h1>AppForge</h1>
          </NavbarHeading>
        </NavbarGroup>
        <NavbarGroup align="end">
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
            <Palette />
            <Canvas />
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
    </div>
  )
}
