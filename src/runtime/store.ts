import { configureStore, createAsyncThunk, createSlice, type PayloadAction } from '@reduxjs/toolkit'
import type { DatasetLoader } from '../data/types.ts'
import type { Dataset, Row, Variable, VariableValue } from '../schema/index.ts'

export type VariablesState = Record<string, VariableValue>

const variablesSlice = createSlice({
  name: 'variables',
  initialState: {} as VariablesState,
  reducers: {
    initializeVariables: (_state, action: PayloadAction<readonly Variable[]>) =>
      Object.fromEntries(action.payload.map((variable) => [variable.id, variable.default])),
    setVariable: (state, action: PayloadAction<{ id: string; value: VariableValue }>) => {
      state[action.payload.id] = action.payload.value
    },
  },
})

export type DatasetState =
  { status: 'loading' } | { status: 'ready'; rows: Row[] } | { status: 'error'; error: string }

export type DatasetsState = Record<string, DatasetState>

interface ThunkExtra {
  loader: DatasetLoader
}

export const loadDataset = createAsyncThunk<
  Row[],
  Dataset,
  { extra: ThunkExtra; state: { datasets: DatasetsState } }
>('datasets/load', (dataset, { extra }) => extra.loader(dataset.source), {
  // Skip if this dataset is already loading or loaded. React StrictMode runs
  // effects twice in development, and this keeps that to one request.
  condition: (dataset, { getState }) => getState().datasets[dataset.id] === undefined,
})

const datasetsSlice = createSlice({
  name: 'datasets',
  initialState: {} as DatasetsState,
  reducers: {},
  extraReducers: (builder) => {
    builder
      .addCase(loadDataset.pending, (state, action) => {
        state[action.meta.arg.id] = { status: 'loading' }
      })
      .addCase(loadDataset.fulfilled, (state, action) => {
        state[action.meta.arg.id] = { status: 'ready', rows: action.payload }
      })
      .addCase(loadDataset.rejected, (state, action) => {
        state[action.meta.arg.id] = {
          status: 'error',
          error: action.error.message ?? 'Unknown error',
        }
      })
  },
})

export const { initializeVariables, setVariable } = variablesSlice.actions

/**
 * Creates the runtime's own Redux store. Every mounted runtime gets a fresh
 * store, separate from the editor's, so the runtime stays embeddable.
 */
export function createRuntimeStore(loader: DatasetLoader) {
  return configureStore({
    reducer: {
      variables: variablesSlice.reducer,
      datasets: datasetsSlice.reducer,
    },
    middleware: (getDefault) =>
      getDefault({
        thunk: { extraArgument: { loader } satisfies ThunkExtra },
        // Dataset rows are validated plain JSON and can be large. The
        // development-only checks walk the whole state after every action,
        // so skip the rows to keep interaction fast.
        serializableCheck: { ignoredPaths: ['datasets'] },
        immutableCheck: { ignoredPaths: ['datasets'] },
      }),
  })
}

export type RuntimeStore = ReturnType<typeof createRuntimeStore>
export type RuntimeState = ReturnType<RuntimeStore['getState']>
export type RuntimeDispatch = RuntimeStore['dispatch']
