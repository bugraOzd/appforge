import '@testing-library/jest-dom/vitest'
import { cleanup } from '@testing-library/react'
import { afterEach } from 'vitest'

// React Testing Library only cleans up automatically when the test runner
// exposes a global afterEach. Vitest globals are off, so clean up explicitly.
afterEach(() => {
  cleanup()
})

// jsdom has no ResizeObserver, which Recharts' ResponsiveContainer needs.
// Charts render with zero size in tests; their data logic is unit-tested.
class ResizeObserverStub {
  observe() {}
  unobserve() {}
  disconnect() {}
}
globalThis.ResizeObserver ??= ResizeObserverStub
