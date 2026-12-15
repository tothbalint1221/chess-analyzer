import { act } from 'react'
import { createRoot } from 'react-dom/client'
import { expect, test, vi } from 'vitest'
import { App } from './App'

test('the chosen side survives a trip to settings and back', async () => {
  vi.stubGlobal('IS_REACT_ACT_ENVIRONMENT', true)
  vi.stubGlobal('ResizeObserver', class {
    observe() {}
    disconnect() {}
  })
  vi.stubGlobal('fetch', async () => Response.json([]))
  const container = document.createElement('div')
  const root = createRoot(container)
  try {
    await act(async () => root.render(<App />))
    expect(container.querySelector('.board.orientation-white')).toBeTruthy()
    const black = container.querySelectorAll<HTMLButtonElement>('.picker__color')[1]
    await act(async () => black.click())
    const [trainer, settings] = container.querySelectorAll<HTMLButtonElement>('nav button')
    await act(async () => settings.click())
    expect(container.querySelector('.preview .board')).toBeTruthy()
    expect(container.querySelector('.table .board')).toBeNull()
    await act(async () => trainer.click())
    expect(container.querySelector('.board.orientation-black')).toBeTruthy()
  } finally {
    await act(async () => root.unmount())
    vi.unstubAllGlobals()
  }
})
