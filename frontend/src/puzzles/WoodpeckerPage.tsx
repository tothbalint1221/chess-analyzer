import { useEffect, useState } from 'react'
import { ArrowLeft } from 'lucide-react'
import type { Settings } from '../settings'
import type { Puzzle } from '../api/PuzzleApiClient'
import type { Cycle, WoodpeckerApiClient, WoodpeckerSet, WoodpeckerState } from '../api/WoodpeckerApiClient'
import { PuzzleLine } from './PuzzleLine'
import { PuzzleSession, type AnalyzePuzzle } from './PuzzleSession'
import { WoodpeckerDashboard } from './WoodpeckerDashboard'
import './woodpecker.css'

interface Props {
  onAnalyze?: AnalyzePuzzle
  api: WoodpeckerApiClient
  settings: Settings
  back: () => void
}

interface Session {
  runId: number
  cycle: Cycle
  line: PuzzleLine
  next?: Puzzle | null
}

export function WoodpeckerPage({ api, settings, back, onAnalyze }: Props) {
  const [collapsed, setCollapsed] = useState(false)
  const [state, setState] = useState<WoodpeckerState>()
  const [sets, setSets] = useState<WoodpeckerSet[]>([])
  const [session, setSession] = useState<Session>()
  const [error, setError] = useState('')
  const [busy, setBusy] = useState(false)
  const [revision, refresh] = useState(0)

  function overview() {
    setSession(undefined)
    setState(undefined)
    setError('')
    refresh(n => n + 1)
  }

  useEffect(() => {
    let cancelled = false
    Promise.all([api.currentWoodpecker(), api.woodpeckerSets()]).then(([current, available]) => {
      if (cancelled) return
      setState(current)
      setSets(available)
    }).catch(() => { if (!cancelled) setError('Could not load Woodpecker.') })
    return () => { cancelled = true }
  }, [api, revision])

  function open(runId: number, cycle: Cycle, puzzle: Puzzle) {
    setSession({ runId, cycle, line: new PuzzleLine(puzzle) })
  }

  async function begin(setId?: string) {
    setBusy(true)
    try {
      const current = setId != null ? await api.startWoodpecker(setId)
        : state?.status === 'resting' ? await api.nextWoodpeckerCycle() : await api.currentWoodpecker()
      setState(current)
      if (current.status === 'solving') {
        if (!current.next_puzzle) throw new Error('Missing puzzle')
        open(current.run.id, current.cycle, current.next_puzzle)
      }
    } catch { setError('Could not open this cycle. Reload your progress before trying again.') }
    finally { setBusy(false) }
  }

  return <section className="woodpecker">
    <div className="heading">
      <h1>Woodpecker</h1>
      {!session && <button className="back" onClick={back} disabled={busy}><ArrowLeft size={16}/> Puzzles</button>}
    </div>
    {error ? <div className="notice" role="alert">{error}<button onClick={overview}>Reload</button></div>
      : session ? <PuzzleSession attemptKey={session.line.puzzle.id} line={session.line} settings={settings}
        collapsed={collapsed} setCollapsed={setCollapsed}
        mode="woodpecker" busy={busy} back={overview} onAnalyze={onAnalyze}
        history={<div className="wp-track">
          <strong>Cycle {session.cycle.number}</strong>
          <progress value={session.cycle.done} max={session.cycle.total} aria-label="Cycle progress"/>
          <span>{session.cycle.done} / {session.cycle.total}</span>
        </div>}
        submit={async attempt => {
          const result = await api.recordWoodpecker({
            ...attempt, run_id: session.runId, cycle: session.cycle.number, puzzle_id: session.line.puzzle.id,
          })
          // Keep the result and its solution on screen until the player advances.
          setSession({ ...session, cycle: result.cycle ?? session.cycle,
            next: result.duplicate || !result.cycle ? null : result.next_puzzle })
          return null
        }}
        nextLabel={session.next === null ? 'View progress' : 'Next puzzle'}
        next={() => {
          if (!session.next) return overview()
          try { open(session.runId, session.cycle, session.next) }
          catch { setError('Could not open the next puzzle.') }
        }}/>
      : state ? <WoodpeckerDashboard api={api} state={state} sets={sets} busy={busy} begin={begin}/>
      : <p role="status">Loading your training plan…</p>}
  </section>
}
