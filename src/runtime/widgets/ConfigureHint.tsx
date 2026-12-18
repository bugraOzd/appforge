import { NonIdealState } from '@blueprintjs/core'

/** Shown by a widget that is missing a setting it needs before it can render. */
export function ConfigureHint({ title }: { title: string }) {
  return (
    <NonIdealState icon="settings" title={title} description="Set it in the widget's properties." />
  )
}
