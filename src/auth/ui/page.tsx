import type { ReactNode } from 'react';
import '../auth.css';
import { usePageTitle } from './page-title';

interface Props {
  title: string;
  /** If it differs from the title */
  heading?: string;
  children: ReactNode;
}

/** The frame of every page in this folder. The styles in auth.css apply only inside of it. */
export function Page({ title, heading = title, children }: Props) {
  usePageTitle(title);
  return (
    <div className="auth">
      <h1>{heading}</h1>
      {children}
    </div>
  );
}
