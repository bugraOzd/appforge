/// <reference types="vite/client" />

interface ImportMetaEnv {
  /** "true" builds the app with accounts. Without it, no code for them ends up in the build. */
  readonly VITE_ACCOUNTS?: string
}
