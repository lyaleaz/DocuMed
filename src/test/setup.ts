import '@testing-library/jest-dom'
import { cleanup } from '@testing-library/react'
import { afterEach, vi, beforeAll } from 'vitest'

// Ensure document and window are available
// jsdom should provide these automatically, but ensure they're available globally
if (typeof globalThis !== 'undefined') {
  // Ensure document is available
  if (typeof document !== 'undefined' && typeof globalThis.document === 'undefined') {
    (globalThis as any).document = document;
  }
  // Ensure window is available
  if (typeof window !== 'undefined' && typeof globalThis.window === 'undefined') {
    (globalThis as any).window = window;
  }
}

beforeAll(() => {
  // Double-check that document is available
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
