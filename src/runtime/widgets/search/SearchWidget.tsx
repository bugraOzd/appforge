import { FormGroup, InputGroup } from '@blueprintjs/core'
import { useEffect, useId, useRef, useState } from 'react'
import type { WidgetComponentProps } from '../../widgetTypes.ts'
import type { SearchProps } from './index.ts'

/** How long typing must pause before the variable is written. */
export const SEARCH_DELAY_MS = 250

/**
 * A text box that writes what is typed to its variable, after a short pause
 * so a large table is not filtered again on every key. An empty box writes
 * `null` (no filter); Escape clears it at once.
 */
export function SearchWidget({ props, outputs, write }: WidgetComponentProps<SearchProps>) {
  const id = useId()
  const written = outputs['value']
  const writtenText = typeof written === 'string' ? written : ''
  const [text, setText] = useState(writtenText)
  const timer = useRef<ReturnType<typeof setTimeout> | null>(null)

  // Follow the variable when something else changes it, unless the user is typing.
  const [seen, setSeen] = useState(writtenText)
  if (writtenText !== seen) {
    setSeen(writtenText)
    if (timer.current === null) setText(writtenText)
  }

  useEffect(
    () => () => {
      if (timer.current !== null) clearTimeout(timer.current)
    },
    [],
  )

  const commit = (value: string, delay: number) => {
    if (timer.current !== null) clearTimeout(timer.current)
    const send = () => {
      timer.current = null
      write('value', value.trim() === '' ? null : value)
    }
    if (delay === 0) send()
    else timer.current = setTimeout(send, delay)
  }

  return (
    <FormGroup label={props.label?.trim() || 'Search'} labelFor={id}>
      <InputGroup
        id={id}
        type="search"
        leftIcon="search"
        value={text}
        onValueChange={(value) => {
          setText(value)
          commit(value, SEARCH_DELAY_MS)
        }}
        onKeyDown={(event) => {
          if (event.key !== 'Escape') return
          setText('')
          commit('', 0)
        }}
      />
    </FormGroup>
  )
}
