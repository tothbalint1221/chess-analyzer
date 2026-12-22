import { useRef, useState, type FormEvent } from 'react'
import { Download, FileUp } from 'lucide-react'
import type { GameImport, GamesApiClient, ImportResult } from '../api/GamesApiClient'
import { gameError } from './review'

const sources = { chesscom: 'Chess.com', lichess: 'Lichess', pgn: 'PGN' }
const speeds = {
  chesscom: ['bullet', 'blitz', 'rapid', 'daily'],
  lichess: ['bullet', 'blitz', 'rapid', 'classical', 'correspondence'],
}

export function GameImportForm({ api, onImport }: { api: GamesApiClient; onImport: (result: ImportResult, message: string) => void }) {
  const [source, setSource] = useState<GameImport['source']>('chesscom')
  const [names, setNames] = useState({ chesscom: '', lichess: '' })
  const username = source === 'pgn' ? '' : names[source]
  const [opponent, setOpponent] = useState('')
  const [color, setColor] = useState<'white' | 'black' | ''>('')
  const [pgn, setPgn] = useState('')
  const [classes, setClasses] = useState(['rapid'])
  const [limit, setLimit] = useState('10')
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState('')
  const file = useRef<HTMLInputElement>(null)

  async function loadFile(input: File) {
    setError('')
    setBusy(true)
    try {
      if (input.size > 2_000_000) { setError('Choose a PGN file under 2 MB.'); return }
      setPgn(await input.text())
    } catch { setError('Could not read the file.') }
    finally { setBusy(false) }
  }

  async function submit(event: FormEvent) {
    event.preventDefault()
    if (busy) return
    const count = limit ? Number(limit) : null
    if (source === 'pgn' && new Blob([pgn]).size > 2_000_000) { setError('PGN exceeds 2 MB.'); return }
    setBusy(true)
    setError('')
    try {
      const result = await api.importGames(source === 'pgn'
        ? { source, pgn: pgn.trim(), limit: count }
        : { source, username: username.trim(), time_classes: classes, limit: count,
            ...(opponent.trim() && { opponent: opponent.trim() }), ...(color && { color }) })
      const filters = [classes.join(', '), opponent.trim() && 'vs ' + opponent.trim(), color && 'as ' + color]
      const message = !result.games.length && source !== 'pgn'
        ? `No matching games found for ${username.trim()} on ${sources[source]} (${filters.filter(Boolean).join(' · ')}). Check the username and filters.`
        : result.imported === 0 && result.skipped > 0
          ? `Already in your library · ${result.skipped} of ${result.games.length} games`
          : `${result.imported} imported · ${result.skipped} skipped`
      onImport(result, message)
    } catch (e) { setError(gameError(e)) }
    finally { setBusy(false) }
  }

  return <form className="card game-import" onSubmit={submit}>
    <h2>Import games</h2>
    <fieldset disabled={busy}>
      <div className="game-sources">{(Object.keys(sources) as GameImport['source'][]).map(key =>
        <button type="button" key={key} aria-pressed={key === source} onClick={() => {
          if (key === source) return
          setSource(key); setClasses(['rapid']); setError(''); setOpponent(''); setColor('')
        }}>{sources[key]}</button>)}</div>
      {source === 'pgn' ? <>
        <label>PGN<textarea rows={6} placeholder="1. e4 e5 2. Nf3 Nc6…" value={pgn} onChange={e => setPgn(e.target.value)}/></label>
        <input hidden ref={file} type="file" accept=".pgn,.txt" onChange={e => {
          const selected = e.target.files?.[0]
          if (selected) void loadFile(selected)
          e.target.value = ''
        }}/>
        <button type="button" onClick={() => file.current?.click()}><FileUp size={16}/> Choose PGN file</button>
      </> : <>
        <label>Username<input value={username} autoComplete="off" placeholder={sources[source] + ' username'}
          onChange={e => setNames({ ...names, [source]: e.target.value })}/></label>
        <div><strong>Time controls</strong>
          <div className="game-speeds">{speeds[source].map(speed =>
            <button type="button" key={speed} aria-pressed={classes.includes(speed)}
              onClick={() => setClasses(classes.includes(speed) ? classes.filter(c => c !== speed) : [...classes, speed])}>{speed}</button>)}</div>
        </div>
      </>}
      <label>Games<select value={limit} onChange={e => setLimit(e.target.value)}>
        {[10, 25, 50, 100].map(n => <option key={n} value={n}>{source === 'pgn' ? 'Up to ' : 'Latest '}{n}</option>)}
        <option value="">All (up to 2,000)</option>
      </select></label>
      {source !== 'pgn' && <details className="import-filters">
        <summary>Advanced settings{(opponent.trim() || color) && <small> · {[opponent.trim(), color].filter(Boolean).join(' · ')}</small>}</summary>
        <label>Opponent name<input autoComplete="off" placeholder="Optional" value={opponent}
          onChange={e => setOpponent(e.target.value)}/></label>
        <label>Your color<select value={color} onChange={e => setColor(e.target.value as typeof color)}>
          <option value="">Any</option><option value="white">White</option><option value="black">Black</option>
        </select></label>
      </details>}
      {error && <p role="alert">{error}</p>}
      <button className="primary" disabled={source === 'pgn' ? !pgn.trim() : !username.trim() || !classes.length}>
        <Download size={17}/>{busy ? 'Loading…' : 'Import games'}
      </button>
    </fieldset>
  </form>
}
