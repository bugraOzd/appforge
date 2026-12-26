import { useEffect } from 'react';

/** The title in index.html. Read when the app starts, before the first page changes it. */
export const APP_NAME = document.title;

/** Sets the title of the browser tab. */
export function usePageTitle(title: string): void {
  useEffect(() => {
    document.title = `${title} | ${APP_NAME}`;
  }, [title]);
}
