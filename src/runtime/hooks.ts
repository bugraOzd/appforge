import { createContext } from 'react'
import { createDispatchHook, createSelectorHook, type ReactReduxContextValue } from 'react-redux'
import type { RuntimeDispatch, RuntimeState } from './store.ts'

/**
 * react-redux normally uses one global context, so a nested <Provider> would
 * hide the outer store. The runtime uses its own context instead: when the
 * editor (with its own store) later mounts the runtime for preview, each part
 * keeps talking to its own store.
 */
export const RuntimeContext = createContext<ReactReduxContextValue<RuntimeState> | null>(null)

export const useRuntimeSelector = createSelectorHook(RuntimeContext).withTypes<RuntimeState>()
export const useRuntimeDispatch = createDispatchHook(RuntimeContext).withTypes<RuntimeDispatch>()
