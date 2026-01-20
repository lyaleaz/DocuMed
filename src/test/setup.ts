import '@testing-library/jest-dom'
import { cleanup } from '@testing-library/react'
import { afterEach, vi, beforeAll } from 'vitest'

beforeAll(() => {
  // Ensure document and window are available
  if (typeof document === 'undefined') {
    throw new Error('document is not defined. jsdom environment may not be set up correctly.');
  }
  if (typeof window === 'undefined') {
    throw new Error('window is not defined. jsdom environment may not be set up correctly.');
  }
});

afterEach(() => {
  cleanup()
})

globalThis.fetch = vi.fn(() =>
  Promise.resolve({
    ok: true,
    json: () => Promise.resolve({}),
  } as Response)
)

Object.defineProperty(window, 'matchMedia', {
  writable: true,
  value: vi.fn().mockImplementation((query) => ({
    matches: false,
    media: query,
    onchange: null,
    addListener: vi.fn(),
    removeListener: vi.fn(),
    addEventListener: vi.fn(),
    removeEventListener: vi.fn(),
    dispatchEvent: vi.fn(),
  })),
})
