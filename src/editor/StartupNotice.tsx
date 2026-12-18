import { Button, Callout } from '@blueprintjs/core'
import { ProblemList } from '../runtime/ProblemList.tsx'
import type { StartupNotice as Notice } from './persistence.ts'

/** Explains why the editor did not open the autosaved app, or that autosave is off. */
export function StartupNotice({ notice, onDismiss }: { notice: Notice; onDismiss: () => void }) {
  const dismiss = (
    <Button variant="minimal" size="small" icon="cross" aria-label="Dismiss" onClick={onDismiss} />
  )
  if (notice.kind === 'unavailable') {
    return (
      <Callout
        intent="warning"
        title="Autosave is off"
        className="af-startup-notice"
        icon="floppy-disk"
      >
        {dismiss}
        This browser does not let the page store data, so your work is lost when you close it. Use
        Export to keep a copy.
      </Callout>
    )
  }
  return (
    <Callout
      intent="warning"
      title="Your saved app could not be opened"
      className="af-startup-notice"
    >
      {dismiss}
      <p>
        The sample app was opened instead.{' '}
        {notice.backupKey !== null ? (
          <>
            The saved data was kept unchanged in this browser's storage under the key{' '}
            <code>{notice.backupKey}</code>.
          </>
        ) : (
          <>
            The saved data was left where it is, and autosave is off so it is not overwritten. Use
            Export to keep your work.
          </>
        )}
      </p>
      <p>What was wrong:</p>
      <ProblemList problems={notice.problems} />
    </Callout>
  )
}
