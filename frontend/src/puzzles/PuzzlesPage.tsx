import { useEffect, useState } from 'react'
import { Repeat2, Trophy } from 'lucide-react'
import { ApiError } from '../api/HttpApiClient'
import type { Attempts, PuzzleApiClient, PuzzleCatalog, PuzzleFilter } from '../api/PuzzleApiClient'
import { Board } from '../components/Board'
import type { Settings } from '../settings'
import { PuzzleLine } from './PuzzleLine'
import { PuzzlePicker } from './PuzzlePicker'
import { PuzzleSession, type AnalyzePuzzle } from './PuzzleSession'
import './puzzles.css'

export function PuzzlesPage({ api, settings, onWoodpecker, onAnalyze }: {
  onAnalyze?: AnalyzePuzzle
  api: PuzzleApiClient; settings: Settings; onWoodpecker?: () => void
}) {
  const [filter, change] = useState<PuzzleFilter>({ include: 'all', rating_min: 0, rating_max: 4000, themes: [] })
  const [catalog, setCatalog] = useState<PuzzleCatalog>()
  const [attempts, setAttempts] = useState<Attempts>()
  const [version, refresh] = useState(0)
  const [active, setActive] = useState<{ line: PuzzleLine; key: number }>()
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState('')
  const [unavailable, setUnavailable] = useState(false)
  const [collapsed, setCollapsed] = useState(false)

  useEffect(() => {
    let cancelled = false
    Promise.all([api.puzzleThemes(), api.puzzleAttempts()]).then(([data, recent]) => {
      if (cancelled) return
      setCatalog(data)
      setAttempts(recent)
      setUnavailable(false)
    }).catch(() => { if (!cancelled) setUnavailable(true) })
    return () => { cancelled = true }
  }, [api, version])

  async function open(id?: string) {
    setBusy(true)
    setError('')
    try {
      const line = new PuzzleLine(await (id ? api.puzzle(id) : api.nextPuzzle(filter)))
      setActive(prev => ({ line, key: (prev?.key ?? 0) + 1 }))
    } catch (e) {
      setError(e instanceof ApiError && e.status === 404
        ? id ? 'Puzzle not found.' : 'No matching puzzles. Try a wider range or different themes.'
        : 'Could not load this puzzle. Please try again.')
    } finally { setBusy(false) }
  }

  const history = <div className="puzzle-history" aria-label="Recent puzzles">
    {attempts?.items.map(a => <button key={a.id} disabled={busy} data-solved={a.solved}
      aria-current={a.puzzle_id === active?.line.puzzle.id} title={'Open puzzle #' + a.puzzle_id}
      onClick={() => open(a.puzzle_id)}>{a.delta > 0 ? '+' : ''}{a.delta}</button>)}
  </div>
  return <section className="puzzles-page">
    <div className="heading"><h1>Puzzles</h1>
      <div className="puzzle-actions">
        {!active && onWoodpecker && <button onClick={onWoodpecker}><Repeat2 size={18}/> Woodpecker</button>}
        {catalog && <strong><Trophy size={18}/> {catalog.rating}</strong>}
      </div>
    </div>
    {unavailable && <div role="alert" className="notice">Puzzle service unavailable.
      <button onClick={() => refresh(n => n + 1)}>Retry</button></div>}
    {error && <p className="notice" role="alert">{error}</p>}
    {active ? <PuzzleSession attemptKey={active.key} line={active.line} settings={settings} busy={busy} onAnalyze={onAnalyze}
      collapsed={collapsed} setCollapsed={setCollapsed}
      history={history} back={() => { setActive(undefined); setError('') }} next={() => open()}
      submit={async attempt => {
        setBusy(true)
        try {
          const result = await api.submitAttempt(active.line.puzzle.id, attempt)
          refresh(n => n + 1)
          return result
        } finally { setBusy(false) }
      }}/> : catalog ? <div className="workspace puzzle-workspace">
        <div className="table"><Board settings={settings} orientation="white"/>{history}</div>
        <PuzzlePicker catalog={catalog} filter={filter} change={change} busy={busy} start={() => open()}/>
      </div> : !unavailable && <p>Loading puzzles…</p>}
  </section>
}
