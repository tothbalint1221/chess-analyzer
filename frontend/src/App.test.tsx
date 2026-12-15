import { flushSync } from 'react-dom'
import { createRoot } from 'react-dom/client'
import { expect, test } from 'vitest'
import { App } from './App'

test('renders an empty page on a dark background', () => {
  const container = document.createElement('div')
  const root = createRoot(container)
  try {
    flushSync(() => root.render(<App />))
    expect(container.querySelector('main')?.childNodes.length).toBe(0)
    expect(getComputedStyle(document.documentElement).backgroundColor).toBe('rgb(18, 20, 25)')
  } finally {
    root.unmount()
  }
})
