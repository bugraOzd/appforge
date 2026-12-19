import { FormGroup, InputGroup, Intent } from '@blueprintjs/core'
import { useId, useState } from 'react'

/**
 * A text field that edits a local draft and commits it on blur or Enter, so
 * the editor does not refetch a dataset on every keystroke. A draft with a
 * problem is not committed, and the problem is shown. Changes made elsewhere
 * (such as Undo) replace the draft.
 */
export function DraftInput({
  label,
  value,
  onCommit,
  problemOf = () => null,
  helperText,
}: {
  label: string
  value: string
  onCommit: (value: string) => void
  /** Why a draft cannot be committed, or null when it can. */
  problemOf?: (draft: string) => string | null
  helperText?: string
}) {
  const id = useId()
  const [draft, setDraft] = useState(value)
  const [seen, setSeen] = useState(value)
  if (seen !== value) {
    // React's pattern for resetting state when a prop changes: during render.
    setSeen(value)
    setDraft(value)
  }
  const problem = problemOf(draft)
  const intent = problem ? Intent.DANGER : Intent.NONE
  const apply = () => {
    if (problem === null && draft.trim() !== value) onCommit(draft.trim())
  }
  return (
    <FormGroup label={label} labelFor={id} intent={intent} helperText={problem ?? helperText}>
      <InputGroup
        id={id}
        size="small"
        value={draft}
        intent={intent}
        onValueChange={setDraft}
        onBlur={apply}
        onKeyDown={(event) => {
          if (event.key === 'Enter') apply()
        }}
      />
    </FormGroup>
  )
}
