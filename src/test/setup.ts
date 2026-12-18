import '@testing-library/jest-dom/vitest'
import { cleanup } from '@testing-library/react'
import { afterEach } from 'vitest'

// React Testing Library only cleans up automatically when the test runner
// exposes a global afterEach. Vitest globals are off, so clean up explicitly.
afterEach(() => {
  cleanup()
})
