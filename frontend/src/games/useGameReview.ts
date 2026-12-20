import { useEffect, useState } from 'react'
import type { GameReview, GamesApiClient, ReviewOptions, SavedGame } from '../api/GamesApiClient'
import { gameError, running } from './review'

export function useGameReview(api: GamesApiClient, id: string) {
  const [game, setGame] = useState<SavedGame>()
  const [review, setReview] = useState<GameReview>()
  const [error, setError] = useState('')
  const [starting, setStarting] = useState(false)
  const [version, setVersion] = useState(0)

  useEffect(() => {
    let cancelled = false
    let timer: number | undefined
    async function poll() {
      const current = await api.getReview(id)
      if (cancelled) return
      setReview(current)
      if (running(current)) timer = window.setTimeout(() => { void poll().catch(fail) }, 1250)
    }
    function fail(e: unknown) {
      if (!cancelled) setError(gameError(e))
    }
    api.getGame(id).then(async data => {
      if (cancelled) return
      setGame(data)
      if (data.review) await poll()
    }).catch(fail)
    return () => { cancelled = true; window.clearTimeout(timer) }
  }, [api, id, version])

  function reload() {
    setError('')
    setVersion(n => n + 1)
  }

  async function start(options: ReviewOptions) {
    setStarting(true)
    setError('')
    try {
      const status = await api.reviewGame(id, options)
      setGame(g => g && { ...g, review: status })
      if (!running(review)) setReview(undefined)
      reload()
    } catch (e) { setError(gameError(e)) }
    finally { setStarting(false) }
  }

  return { game, review, error, reload, start, starting }
}
