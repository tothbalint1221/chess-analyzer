import { useEffect, useState } from 'react'
import { ApiError, type AnalysisApiClient, type Evaluation } from '../api'
import type { EngineSettings } from '../settings'

export type EngineState = 'off' | 'thinking' | 'ready' | 'unavailable' | 'error'

const LIGHT_DEPTH = 8
const DELAY_MS = 120

/** What to ask the engine for: full lines, a light one-line search for the bar alone, or nothing. */
export function engineRequest(settings: EngineSettings): { lines: number; depth: number } | null {
  if (!settings.enabled || (!settings.showLines && !settings.evalBar && !settings.bestMoveArrow)) return null
  if (settings.showLines) return { lines: settings.lines, depth: settings.depth }
  return { lines: 1, depth: Math.min(settings.depth, LIGHT_DEPTH) }
}

/** Evaluates `fen` whenever it changes. Stops asking while the page is not active.
 *  Answers for an older position are dropped, and so is the server's 409 for a replaced request. */
export function useEngine(api: AnalysisApiClient, fen: string, settings: EngineSettings, active: boolean) {
  const [evaluation, setEvaluation] = useState<Evaluation>()
  const [state, setState] = useState<EngineState>('off')
  const request = engineRequest(settings)
  const lines = request?.lines
  const depth = request?.depth

  useEffect(() => {
    if (!active || lines === undefined || depth === undefined) {
      setState('off')
      return
    }
    let current = true
    setState(state => (state === 'unavailable' ? state : 'thinking'))
    const timer = setTimeout(() => {
      api.evaluate({ fen, lines, depth }).then(result => {
        if (!current) return
        setEvaluation(result)
        setState('ready')
      }).catch(error => {
        if (!current || (error instanceof ApiError && error.status === 409)) return
        setState(error instanceof ApiError && error.status === 503 ? 'unavailable' : 'error')
      })
    }, DELAY_MS)
    return () => {
      current = false
      clearTimeout(timer)
    }
  }, [api, fen, lines, depth, active])

  return { evaluation: evaluation?.fen === fen ? evaluation : undefined, state }
}
