import { useEffect, useState } from 'react'
import type { AnalysisApiClient, RecognizedOpening } from '../api'

/** The named opening of the moves played so far (UCI from the start). Keeps the last answer while loading. */
export function useOpening(api: AnalysisApiClient, moves: string[], active: boolean) {
  const [opening, setOpening] = useState<RecognizedOpening | null>(null)
  const key = moves.join(' ')

  useEffect(() => {
    if (!active) return
    if (key === '') {
      setOpening(null)
      return
    }
    let current = true
    api.recognizeOpening(key.split(' '))
      .then(result => { if (current) setOpening(result.opening) })
      .catch(() => { if (current) setOpening(null) })
    return () => { current = false }
  }, [api, key, active])

  return opening
}
