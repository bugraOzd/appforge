import { useDispatch, useSelector } from 'react-redux'
import type { EditorDispatch, EditorState } from './store.ts'

/** Typed hooks for the editor store, which uses react-redux's default context. */
export const useEditorSelector = useSelector.withTypes<EditorState>()
export const useEditorDispatch = useDispatch.withTypes<EditorDispatch>()
