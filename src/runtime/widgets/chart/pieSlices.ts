import type { Group } from '../../aggregate.ts'

/**
 * Categorical colours in a fixed order (a palette checked for colour-blind
 * separation on a white surface). Slices take them in order, never cycled.
 */
export const SLICE_COLORS = [
  '#257de0',
  '#f47230',
  '#00b894',
  '#f2a600',
  '#ee7fac',
  '#008a17',
  '#6a4ce2',
] as const

/** The neutral colour of the "Other" slice. */
export const OTHER_COLOR = '#8f99a8'
export const OTHER_KEY = 'Other'

export interface Slice {
  key: string
  value: number
  color: string
  /** Whether this is the slice that folds the smallest groups together. */
  other: boolean
}

/**
 * The largest groups as slices, in group order so a group keeps its colour
 * when values change. Groups past the palette fold into one "Other" slice.
 * Empty and non-positive values are left out: they have no share.
 */
export function pieSlices(groups: readonly Group[]): Slice[] {
  const positive = groups.filter(
    (group): group is Group & { value: number } => group.value !== null && group.value > 0,
  )
  const fits = positive.length <= SLICE_COLORS.length
  const kept = new Set(
    (fits ? positive : [...positive].sort((a, b) => b.value - a.value))
      .slice(0, SLICE_COLORS.length - (fits ? 0 : 1))
      .map((group) => group.key),
  )
  const slices: Slice[] = positive
    .filter((group) => kept.has(group.key))
    .map((group, index) => ({
      key: group.key,
      value: group.value,
      color: SLICE_COLORS[index] ?? OTHER_COLOR,
      other: false,
    }))
  const rest = positive.filter((group) => !kept.has(group.key))
  if (rest.length > 0) {
    slices.push({
      key: OTHER_KEY,
      value: rest.reduce((sum, group) => sum + group.value, 0),
      color: OTHER_COLOR,
      other: true,
    })
  }
  return slices
}
