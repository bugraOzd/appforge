import { createAction } from '@reduxjs/toolkit'
import type { AppDocument } from '../schema/index.ts'

export const undo = createAction('history/undo')
export const redo = createAction('history/redo')

/** Older steps are dropped beyond this many. */
export const HISTORY_LIMIT = 100
/** Edits with the same merge key closer together than this become one undo step. */
export const MERGE_WINDOW_MS = 1000

/** Lets a run of small edits (such as typing in a field) undo as one step. */
export interface MergeMeta {
  mergeKey: string
  /** Time of the edit in milliseconds. */
  at: number
}

export interface HistoryState {
  /** Earlier documents, oldest first. */
  past: AppDocument[]
  /** Documents that were undone, next redo first. */
  future: AppDocument[]
  /** The merge key and time of the last recorded edit, if it had one. */
  lastMerge: MergeMeta | null
}

export const initialHistory: HistoryState = { past: [], future: [], lastMerge: null }

/**
 * Records that the document changed from `previous`. An edit that continues
 * the last one (same merge key, within the merge window) extends that step
 * instead of adding a new one. Any new change clears the redo list.
 */
export function recordChange(
  history: HistoryState,
  previous: AppDocument,
  merge: MergeMeta | undefined,
): HistoryState {
  const last = history.lastMerge
  if (
    merge &&
    last &&
    last.mergeKey === merge.mergeKey &&
    merge.at - last.at <= MERGE_WINDOW_MS &&
    history.past.length > 0
  ) {
    return { past: history.past, future: [], lastMerge: merge }
  }
  return {
    past: [...history.past, previous].slice(-HISTORY_LIMIT),
    future: [],
    lastMerge: merge ?? null,
  }
}
