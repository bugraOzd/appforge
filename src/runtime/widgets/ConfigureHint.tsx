import { EmptyState } from './EmptyState.tsx'

/** Shown by a widget that is missing a setting it needs before it can render. */
export function ConfigureHint({ title }: { title: string }) {
  return (
    <EmptyState icon="settings" title={title} description="Set it in the widget's properties." />
  )
}
