import type { Settings, Theme } from './types'

const DARK_QUERY = '(prefers-color-scheme: dark)'

/** 'system' becomes 'dark' or 'light' from the operating system setting. */
export function resolveTheme(theme: Theme): 'dark' | 'light' {
  if (theme !== 'system') return theme
  return globalThis.matchMedia?.(DARK_QUERY).matches === false ? 'light' : 'dark'
}

/** Puts the settings on the page: CSS reads data-theme, data-board, data-pieces and --accent. */
export function applySettings(settings: Settings, root: HTMLElement = document.documentElement): void {
  root.dataset.theme = resolveTheme(settings.theme)
  root.dataset.board = settings.boardStyle
  root.dataset.pieces = settings.pieces
  root.style.setProperty('--accent', settings.accent)
}

/** Calls onChange when the operating system switches between dark and light. Returns a stop function. */
export function watchSystemTheme(onChange: () => void): () => void {
  const query = globalThis.matchMedia?.(DARK_QUERY)
  if (!query) return () => {}
  query.addEventListener('change', onChange)
  return () => query.removeEventListener('change', onChange)
}
