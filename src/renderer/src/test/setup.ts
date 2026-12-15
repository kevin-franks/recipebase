import '@testing-library/jest-dom/vitest'
import { afterEach, beforeEach, vi } from 'vitest'
import { cleanup } from '@testing-library/react'
import { createFakeApi } from './fake-api'

export function mockMatchMedia(matches = false) {
  const listeners = new Set<(event: MediaQueryListEvent) => void>()
  const media = {
    matches,
    addEventListener: vi.fn((_: string, fn: (event: MediaQueryListEvent) => void) =>
      listeners.add(fn)
    ),
    removeEventListener: vi.fn((_: string, fn: (event: MediaQueryListEvent) => void) =>
      listeners.delete(fn)
    )
  }
  window.matchMedia = vi.fn(() => media as unknown as MediaQueryList)
  return {
    media,
    emit(next: boolean) {
      listeners.forEach((fn) => fn({ matches: next } as MediaQueryListEvent))
    }
  }
}

mockMatchMedia()

beforeEach(() => {
  createFakeApi()
})

afterEach(() => {
  cleanup()
  window.localStorage.clear()
  document.documentElement.className = ''
  mockMatchMedia()
})
