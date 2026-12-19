import { NonIdealState, type IconName } from '@blueprintjs/core'

interface EmptyStateProps {
  title: string
  description: string
  icon?: IconName
}

/**
 * Blueprint's NonIdealState, with the title as bold text instead of an `<h4>`.
 * A message such as "Nothing selected" is not a section of the page, and an
 * `<h4>` right under the page's `<h1>` would break the heading outline that
 * screen-reader users navigate by.
 */
export function EmptyState({ title, description, icon }: EmptyStateProps) {
  return (
    <NonIdealState
      icon={icon}
      description={
        <div>
          <p className="af-empty-title">{title}</p>
          <p>{description}</p>
        </div>
      }
    />
  )
}
