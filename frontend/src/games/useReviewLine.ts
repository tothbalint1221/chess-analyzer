import { useEffect, useState } from 'react'
import type { AnalysisApiClient, EngineLine } from '../api'
import { gameError, replay, type Position } from './review'

const MAX_PLIES = 10

interface Branch {
  moves: Position[]
  cursor: number
  played: number
  visited: number
  returnPly: number
  anchor: Position
  line?: EngineLine
  error?: string
  ready?: boolean
}

/** A manual move starts a search. Stepping through its result keeps the same line. */
export function useReviewLine(api: AnalysisApiClient, active: boolean, enabled: boolean, depth: number) {
  const [branch, setBranch] = useState<Branch>()
  const anchor = branch?.anchor
  const ready = branch?.ready
  useEffect(() => {
    if (!active || !enabled || !anchor || ready) return
    let cancelled = false
    const fen = anchor.fen
    const timer = window.setTimeout(async () => {
      try {
        const result = await api.evaluate({ fen, depth, lines: 1 })
        if (cancelled || result.fen !== fen) return
        const line = result.lines[0]
        const replies = replay({ start_fen: fen, moves: line?.moves.slice(0, MAX_PLIES) ?? [] }).slice(1)
        setBranch(b => b?.anchor === anchor
          ? { ...b, moves: [...b.moves, ...replies], line, ready: true } : b)
      } catch (error) {
        if (!cancelled) setBranch(b => b?.anchor === anchor ? { ...b, error: gameError(error), ready: true } : b)
      }
    }, 120)
    return () => { cancelled = true; window.clearTimeout(timer) }
  }, [active, enabled, api, anchor, ready, depth])

  const limit = branch ? (enabled ? branch.moves.length : branch.visited) : undefined

  function seek(cursor: number) {
    setBranch(b => {
      if (!b || b.anchor !== anchor || limit === undefined || cursor < 0 || cursor > limit) return b
      return { ...b, cursor, visited: Math.max(b.visited, cursor) }
    })
  }

  function play(move: Position, returnPly: number) {
    const moves = [...(branch?.moves.slice(0, branch.cursor) ?? []), move]
    setBranch({ moves, cursor: moves.length, played: moves.length, visited: moves.length,
      anchor: move, returnPly: branch?.returnPly ?? returnPly })
  }

  return { branch, limit, seek, play, clear: () => setBranch(undefined) }
}

export type ReviewBranch = Branch
