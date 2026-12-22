import { useEffect, useRef, useState } from 'react'
import type { PracticeMode } from '../analysis/Continuation'
import type { Page } from './Navigation'

export type Panel = 'menu' | 'setup' | 'play' | 'explorer' | 'saved'
interface View {
  page: Page
  panel: Panel
  game?: string
  woodpecker?: boolean
  fromPuzzle?: boolean
  trainer: 'picker' | 'line' | PracticeMode
}

const initial: View = { page: 'analysis', panel: 'menu', trainer: 'picker' }

/** Only view transitions go in browser history. Chess positions stay in their workspaces. */
export function useAppHistory() {
  const [view, setView] = useState(initial)
  const current = useRef(view)

  useEffect(() => {
    window.history.replaceState({ chessView: current.current }, '')
    function restore(event: PopStateEvent) {
      const target = event.state?.chessView as View | undefined
      if (!target) return
      current.current = target
      setView(target)
    }
    window.addEventListener('popstate', restore)
    return () => window.removeEventListener('popstate', restore)
  }, [])

  function navigate(change: Partial<View>) {
    const next = { ...current.current, ...change }
    if (next.page !== 'analysis') delete next.fromPuzzle
    if (JSON.stringify(next) === JSON.stringify(current.current)) return
    window.history.pushState({ chessView: next }, '')
    current.current = next
    setView(next)
  }

  return { view, navigate }
}
