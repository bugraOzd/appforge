import { useEffect, type ComponentProps } from 'react'
import { APP_NAME } from '../../auth'
import { Editor } from '../../editor/Editor.tsx'
import { AccountMenu } from './AccountMenu.tsx'

/** The editor with the account menu. It needs no login and does not wait for the API. */
export function EditorPage(props: Omit<ComponentProps<typeof Editor>, 'accountMenu'>) {
  // The account pages set their own titles, which would stay after coming back.
  useEffect(() => {
    document.title = APP_NAME
  }, [])
  return <Editor {...props} accountMenu={<AccountMenu />} />
}
