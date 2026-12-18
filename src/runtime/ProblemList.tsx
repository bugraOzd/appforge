import type { ValidationError } from '../schema/index.ts'

interface ProblemListProps {
  problems: readonly ValidationError[]
  /** If given, problems that belong to a widget become buttons that call it. */
  onSelectWidget?: (widgetId: string) => void
}

/** Validation problems as plain sentences, with the document path as a muted detail. */
export function ProblemList({ problems, onSelectWidget }: ProblemListProps) {
  return (
    <ul className="af-problems">
      {problems.map(({ message, path, widgetId }, index) => (
        <li key={index}>
          {onSelectWidget && widgetId !== undefined ? (
            <button
              type="button"
              className="af-problem-link"
              onClick={() => onSelectWidget(widgetId)}
            >
              {message}
            </button>
          ) : (
            message
          )}
          {path ? (
            <>
              {' '}
              <code className="af-problem-path">{path}</code>
            </>
          ) : null}
        </li>
      ))}
    </ul>
  )
}
