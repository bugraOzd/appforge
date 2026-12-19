import {
  configureStore,
  createSlice,
  type PayloadAction,
  type UnknownAction,
} from '@reduxjs/toolkit'
import { z } from 'zod'
import {
  CURRENT_VERSION,
  type AppDocument,
  type Dataset,
  type DatasetSource,
  type FilterOp,
  type LayoutItem,
  type VariableType,
  type Widget,
  type WidgetFilter,
} from '../schema/index.ts'
import { registry } from '../runtime/registry.ts'
import { datasetKeys, datasetUsers, renameDatasetRefs } from './datasets/datasetRefs.ts'
import {
  initialHistory,
  recordChange,
  redo,
  undo,
  type HistoryState,
  type MergeMeta,
} from './history.ts'
import { bottomOf, compactLayout, keyboardLayoutChange, type ArrowKey } from './layout.ts'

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

/** A document with the given datasets and nothing else: the "New app" start. */
export function emptyDocument(datasets: readonly Dataset[]): AppDocument {
  return {
    version: CURRENT_VERSION,
    datasets: [...datasets],
    variables: [],
    layout: [],
    widgets: [],
  }
}

/** `base`, or `base2`, `base3`, ... if it is taken. */
function uniqueName(base: string, taken: ReadonlySet<string>): string {
  if (!taken.has(base)) return base
  let n = 2
  while (taken.has(`${base}${n}`)) n += 1
  return `${base}${n}`
}

/**
 * A free variable name for a widget's slot. The widget type may propose one
 * (a filter proposes its field); otherwise the slot name is used.
 */
export function suggestVariableName(document: AppDocument, widget: Widget, slot: string): string {
  const proposed = registry[widget.type]?.suggestVariableName?.(slot, widget.props)
  const taken = new Set(document.variables.map((variable) => variable.id))
  return uniqueName(proposed?.trim() || slot, taken)
}

/** Why `name` cannot be a new variable's name, or null if it can. */
export function variableNameProblem(document: AppDocument, name: string): string | null {
  const trimmed = name.trim()
  if (trimmed === '') return 'Enter a name.'
  if (document.variables.some((variable) => variable.id === trimmed)) {
    return `A variable called "${trimmed}" already exists.`
  }
  return null
}

/** The operator a new filter on a variable of each filterable type starts with. */
export const defaultFilterOp: Record<Exclude<VariableType, 'row'>, FilterOp> = {
  string: 'equals',
  list: 'in',
  range: 'between',
}

/** Whether widgets can filter on a variable of this type (rows cannot). */
export function isFilterableType(type: VariableType): type is Exclude<VariableType, 'row'> {
  return type !== 'row'
}

/**
 * A new filter on `variableId`. The widget that writes the variable proposes
 * the column and operator (a Filter its field with `equals`, a Search box any
 * column with `contains`); otherwise the column is left to choose.
 */
export function suggestFilter(document: AppDocument, variableId: string): WidgetFilter {
  for (const widget of document.widgets) {
    for (const [slot, written] of Object.entries(widget.writes ?? {})) {
      if (written !== variableId) continue
      const proposal = registry[widget.type]?.suggestFilter?.(slot, widget.props)
      if (proposal) return { variable: variableId, ...proposal }
    }
  }
  const type = document.variables.find((variable) => variable.id === variableId)?.type
  const op = type !== undefined && isFilterableType(type) ? defaultFilterOp[type] : 'equals'
  return { variable: variableId, field: '', op }
}

export type SlotKind = 'reads' | 'writes'

/** One slot of one widget. */
export interface SlotRef {
  widgetId: string
  kind: SlotKind
  slot: string
}

/** Binds a slot to a variable, or disconnects it when `variableId` is null. */
function bindSlot(document: AppDocument, ref: SlotRef & { variableId: string | null }) {
  const widget = document.widgets.find((candidate) => candidate.id === ref.widgetId)
  if (!widget) return
  const bindings = { ...widget[ref.kind] }
  if (ref.variableId === null) delete bindings[ref.slot]
  else bindings[ref.slot] = ref.variableId
  if (Object.keys(bindings).length > 0) widget[ref.kind] = bindings
  else delete widget[ref.kind]
}

/** Fills empty top-level dataset fields with the document's first dataset. */
function withDefaultDataset(
  schema: z.ZodType,
  props: Record<string, unknown>,
  datasetId: string | undefined,
): Record<string, unknown> {
  if (datasetId === undefined) return props
  const filled = { ...props }
  for (const key of datasetKeys(schema)) {
    if (filled[key] === '') filled[key] = datasetId
  }
  return filled
}

const documentSlice = createSlice({
  name: 'document',
  // createEditorStore always passes the real document in.
  initialState: emptyDocument([]),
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
    widgetPropsChanged: {
      reducer: (
        state,
        action: PayloadAction<{ id: string; props: Record<string, unknown> }, string, MergeMeta>,
      ) => {
        const widget = state.widgets.find((candidate) => candidate.id === action.payload.id)
        if (widget) widget.props = action.payload.props
      },
      // Settings edits of one widget in quick succession (typing) undo as one step.
      prepare: (payload: { id: string; props: Record<string, unknown> }) => ({
        payload,
        meta: { mergeKey: `props:${payload.id}`, at: Date.now() },
      }),
    },
    variableCreated: (
      state,
      action: PayloadAction<{ id: string; type: VariableType; bindTo?: SlotRef }>,
    ) => {
      const { id, type, bindTo } = action.payload
      if (id === '' || state.variables.some((variable) => variable.id === id)) return
      state.variables.push({ id, type, default: null })
      // One action, so creating a variable for a slot is also one undo step later.
      if (bindTo) bindSlot(state, { ...bindTo, variableId: id })
    },
    slotBound: (state, action: PayloadAction<SlotRef & { variableId: string | null }>) => {
      bindSlot(state, action.payload)
    },
    filterAdded: (state, action: PayloadAction<{ widgetId: string; filter: WidgetFilter }>) => {
      const widget = state.widgets.find((candidate) => candidate.id === action.payload.widgetId)
      if (widget) widget.filters = [...(widget.filters ?? []), action.payload.filter]
    },
    filterChanged: (
      state,
      action: PayloadAction<{ widgetId: string; index: number; filter: WidgetFilter }>,
    ) => {
      const { widgetId, index, filter } = action.payload
      const filters = state.widgets.find((candidate) => candidate.id === widgetId)?.filters
      if (filters && index >= 0 && index < filters.length) filters[index] = filter
    },
    filterRemoved: (state, action: PayloadAction<{ widgetId: string; index: number }>) => {
      const widget = state.widgets.find((candidate) => candidate.id === action.payload.widgetId)
      if (!widget?.filters) return
      widget.filters = widget.filters.filter((_, index) => index !== action.payload.index)
      if (widget.filters.length === 0) delete widget.filters
    },
    variableDeleted: (state, action: PayloadAction<string>) => {
      state.variables = state.variables.filter((variable) => variable.id !== action.payload)
      for (const widget of state.widgets) {
        if (widget.filters) {
          widget.filters = widget.filters.filter((filter) => filter.variable !== action.payload)
          if (widget.filters.length === 0) delete widget.filters
        }
        for (const kind of ['reads', 'writes'] as const) {
          const bindings = widget[kind]
          if (!bindings) continue
          for (const [slot, variableId] of Object.entries(bindings)) {
            if (variableId === action.payload) delete bindings[slot]
          }
          if (Object.keys(bindings).length === 0) delete widget[kind]
        }
      }
    },
    datasetSourceChanged: (state, action: PayloadAction<{ id: string; source: DatasetSource }>) => {
      const dataset = state.datasets.find((candidate) => candidate.id === action.payload.id)
      if (dataset) dataset.source = action.payload.source
    },
    datasetAdded: (state, action: PayloadAction<Dataset>) => {
      const { id } = action.payload
      if (id.trim() === '' || state.datasets.some((dataset) => dataset.id === id)) return
      state.datasets.push(action.payload)
    },
    /** Renames a dataset; the widgets that read it follow the new id. */
    datasetRenamed: (state, action: PayloadAction<{ from: string; to: string }>) => {
      const { from, to } = action.payload
      const dataset = state.datasets.find((candidate) => candidate.id === from)
      if (!dataset || to.trim() === '' || state.datasets.some((other) => other.id === to)) return
      dataset.id = to
      renameDatasetRefs(state, from, to)
    },
    /** Removes a dataset, unless a widget still reads it (the panel says which). */
    datasetRemoved: (state, action: PayloadAction<string>) => {
      if (datasetUsers(state, action.payload).length > 0) return
      state.datasets = state.datasets.filter((dataset) => dataset.id !== action.payload)
    },
    documentReplaced: (_state, action: PayloadAction<AppDocument>) => ({
      ...action.payload,
      layout: compactLayout(action.payload.layout),
    }),
    widgetDeleted: (state, action: PayloadAction<string>) => {
      state.widgets = state.widgets.filter((widget) => widget.id !== action.payload)
      state.layout = compactLayout(state.layout.filter((item) => item.i !== action.payload))
    },
  },
})

export const {
  widgetAdded,
  layoutChanged,
  widgetPropsChanged,
  widgetDeleted,
  variableCreated,
  slotBound,
  filterAdded,
  filterChanged,
  filterRemoved,
  variableDeleted,
  documentReplaced,
  datasetSourceChanged,
  datasetAdded,
  datasetRenamed,
  datasetRemoved,
} = documentSlice.actions

/** Edit the app, try it, or look through the data of its datasets. */
export type EditorMode = 'edit' | 'preview' | 'data'

/** Whether the latest document is in browser storage. */
export interface SaveState {
  status: 'saved' | 'pending' | 'error' | 'off'
  /** Why saving failed, for `error`. */
  reason?: string
}

export interface EditorUiState {
  selectedWidgetId: string | null
  mode: EditorMode
  save: SaveState
}

const editorSlice = createSlice({
  name: 'editor',
  initialState: {
    selectedWidgetId: null,
    mode: 'edit',
    save: { status: 'saved' },
  } as EditorUiState,
  reducers: {
    widgetSelected: (state, action: PayloadAction<string | null>) => {
      state.selectedWidgetId = action.payload
    },
    modeChanged: (state, action: PayloadAction<EditorMode>) => {
      state.mode = action.payload
    },
    saveStatusChanged: (state, action: PayloadAction<SaveState>) => {
      state.save = action.payload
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
      .addCase(documentReplaced, (state) => {
        state.selectedWidgetId = null
      })
  },
})

export const { widgetSelected, modeChanged, saveStatusChanged } = editorSlice.actions

export interface EditorState {
  /** The document being edited: the present of the undo history. */
  document: AppDocument
  editor: EditorUiState
  history: HistoryState
}

/**
 * Runs the slices and keeps the undo history. Every change to the document
 * pushes the previous document onto the history, so all document actions are
 * undoable without each reducer knowing about it.
 */
function editorReducer(state: EditorState, action: UnknownAction): EditorState {
  const editor = editorSlice.reducer(state.editor, action)
  let { document, history } = state

  if (undo.match(action)) {
    const previous = history.past.at(-1)
    if (previous) {
      history = {
        past: history.past.slice(0, -1),
        future: [document, ...history.future],
        lastMerge: null,
      }
      document = previous
    }
  } else if (redo.match(action)) {
    const [next, ...rest] = history.future
    if (next) {
      history = { past: [...history.past, document], future: rest, lastMerge: null }
      document = next
    }
  } else {
    document = documentSlice.reducer(document, action)
    // Some reducers rebuild arrays (filtering, compacting the layout) even when
    // nothing ends up different. Keep the old document then, so no empty undo
    // step is recorded. The document is plain JSON, so comparing its JSON is exact.
    if (
      document !== state.document &&
      JSON.stringify(document) === JSON.stringify(state.document)
    ) {
      document = state.document
    }
    if (document !== state.document) {
      const merge = widgetPropsChanged.match(action) ? action.meta : undefined
      history = recordChange(history, state.document, merge)
    }
  }

  // A selected widget can disappear through undo or redo; drop the selection then.
  const selected = editor.selectedWidgetId
  const selection =
    selected !== null && !document.widgets.some((widget) => widget.id === selected)
      ? { ...editor, selectedWidgetId: null }
      : editor

  if (document === state.document && selection === state.editor && history === state.history) {
    return state
  }
  return { document, editor: selection, history }
}

export function createEditorStore(
  initialDocument: AppDocument,
  { autosave = 'on' }: { autosave?: 'on' | 'off' } = {},
) {
  const preloadedState: EditorState = {
    document: { ...initialDocument, layout: compactLayout(initialDocument.layout) },
    editor: {
      selectedWidgetId: null,
      mode: 'edit',
      save: { status: autosave === 'on' ? 'saved' : 'off' },
    },
    history: initialHistory,
  }
  return configureStore({
    reducer: (state: EditorState | undefined, action: UnknownAction) =>
      editorReducer(state ?? preloadedState, action),
    preloadedState,
  })
}

export type EditorStore = ReturnType<typeof createEditorStore>
export type EditorDispatch = EditorStore['dispatch']

/** Adds a widget with the next free id for its type and selects it. */
export const addWidget =
  (type: string, position: { x: number; y: number } | null = null) =>
  (dispatch: EditorDispatch, getState: () => EditorState) => {
    const id = nextWidgetId(getState().document, type)
    dispatch(widgetAdded({ id, type, ...position }))
    return id
  }

/**
 * Moves (or with `resize`, resizes) a widget for an arrow key press. Returns
 * the widget's new layout, or null if the key changed nothing.
 */
export const nudgeWidget =
  (id: string, key: ArrowKey, resize: boolean) =>
  (dispatch: EditorDispatch, getState: () => EditorState): LayoutItem | null => {
    const change = keyboardLayoutChange(getState().document.layout, id, key, resize)
    if (change.length === 0) return null
    dispatch(layoutChanged(change))
    return getState().document.layout.find((item) => item.i === id) ?? null
  }
