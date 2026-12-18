import { configureStore, createSlice, type PayloadAction } from '@reduxjs/toolkit'
import { z } from 'zod'
import type { AppDocument, LayoutItem } from '../schema/index.ts'
import { propHints } from '../runtime/propHints.ts'
import { registry } from '../runtime/registry.ts'
import { bottomOf, compactLayout } from './layout.ts'

export interface WidgetAddedPayload {
  id: string
  type: string
  /** Grid cell to place the widget at. Omit to place it below everything. */
  x?: number
  y?: number
}

/** The next unused id for a widget type: `table1`, `table2`, ... */
export function nextWidgetId(document: AppDocument, type: string): string {
  const taken = new Set(document.widgets.map((widget) => widget.id))
  let n = 1
  while (taken.has(`${type}${n}`)) n += 1
  return `${type}${n}`
}

/** Fills empty top-level dataset fields with the document's first dataset. */
function withDefaultDataset(
  schema: z.ZodType,
  props: Record<string, unknown>,
  datasetId: string | undefined,
): Record<string, unknown> {
  if (datasetId === undefined || !(schema instanceof z.ZodObject)) return props
  const filled = { ...props }
  for (const [key, field] of Object.entries(schema.shape as Record<string, z.ZodType>)) {
    if (propHints.get(field)?.control === 'dataset' && filled[key] === '') filled[key] = datasetId
  }
  return filled
}

const documentSlice = createSlice({
  name: 'document',
  // Replaced by createEditorStore's preloaded state.
  initialState: null as unknown as AppDocument,
  reducers: {
    widgetAdded: (state, action: PayloadAction<WidgetAddedPayload>) => {
      const { id, type, x, y } = action.payload
      const definition = registry[type]
      if (!definition || state.widgets.some((widget) => widget.id === id)) return
      const props = withDefaultDataset(
        definition.propsSchema,
        definition.defaultProps(),
        state.datasets[0]?.id,
      )
      state.widgets.push({ id, type, props })
      state.layout.push({
        i: id,
        x: x ?? 0,
        y: y ?? bottomOf(state.layout),
        ...definition.defaultSize,
      })
      state.layout = compactLayout(state.layout)
    },
    layoutChanged: (state, action: PayloadAction<readonly LayoutItem[]>) => {
      const changes = new Map(action.payload.map((item) => [item.i, item]))
      state.layout = compactLayout(
        state.layout.map((item) => {
          const change = changes.get(item.i)
          return change ? { i: item.i, x: change.x, y: change.y, w: change.w, h: change.h } : item
        }),
      )
    },
    widgetPropsChanged: (
      state,
      action: PayloadAction<{ id: string; props: Record<string, unknown> }>,
    ) => {
      const widget = state.widgets.find((candidate) => candidate.id === action.payload.id)
      if (widget) widget.props = action.payload.props
    },
    widgetDeleted: (state, action: PayloadAction<string>) => {
      state.widgets = state.widgets.filter((widget) => widget.id !== action.payload)
      state.layout = compactLayout(state.layout.filter((item) => item.i !== action.payload))
    },
  },
})

export const { widgetAdded, layoutChanged, widgetPropsChanged, widgetDeleted } =
  documentSlice.actions

export type EditorMode = 'edit' | 'preview'

export interface EditorUiState {
  selectedWidgetId: string | null
  mode: EditorMode
}

const editorSlice = createSlice({
  name: 'editor',
  initialState: { selectedWidgetId: null, mode: 'edit' } as EditorUiState,
  reducers: {
    widgetSelected: (state, action: PayloadAction<string | null>) => {
      state.selectedWidgetId = action.payload
    },
    modeChanged: (state, action: PayloadAction<EditorMode>) => {
      state.mode = action.payload
    },
  },
  extraReducers: (builder) => {
    builder
      .addCase(widgetAdded, (state, action) => {
        state.selectedWidgetId = action.payload.id
      })
      .addCase(widgetDeleted, (state, action) => {
        if (state.selectedWidgetId === action.payload) state.selectedWidgetId = null
      })
  },
})

export const { widgetSelected, modeChanged } = editorSlice.actions

export function createEditorStore(initialDocument: AppDocument) {
  return configureStore({
    reducer: { document: documentSlice.reducer, editor: editorSlice.reducer },
    preloadedState: {
      document: { ...initialDocument, layout: compactLayout(initialDocument.layout) },
      editor: { selectedWidgetId: null, mode: 'edit' as EditorMode },
    },
  })
}

export type EditorStore = ReturnType<typeof createEditorStore>
export type EditorState = ReturnType<EditorStore['getState']>
export type EditorDispatch = EditorStore['dispatch']

/** Adds a widget with the next free id for its type and selects it. */
export const addWidget =
  (type: string, position: { x: number; y: number } | null = null) =>
  (dispatch: EditorDispatch, getState: () => EditorState) => {
    const id = nextWidgetId(getState().document, type)
    dispatch(widgetAdded({ id, type, ...position }))
    return id
  }
