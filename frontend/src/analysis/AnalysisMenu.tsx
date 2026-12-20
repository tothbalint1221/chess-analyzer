import { useEffect, useRef, useState } from 'react'
import { ArrowLeft, Bookmark, ChevronRight, Compass, Files, Grid2X2, Plus, Upload } from 'lucide-react'
import type { MastersApiClient, MastersPosition } from '../api'

interface MenuProps {
  resume?: () => void
  setup: () => void
  start: () => void
  games: () => void
  saved: () => void
  explore: () => void
  load: (text: string) => void
  busy: boolean
}

export function AnalysisMenu({ setup, start, games, saved, explore, load, busy, resume }: MenuProps) {
  const [text, setText] = useState('')
  const [error, setError] = useState('')
  const input = useRef<HTMLInputElement>(null)
  const actions = [
    { title: 'Set up position', hint: 'Place pieces anywhere on the board', icon: Grid2X2, action: setup },
    { title: 'New analysis', hint: 'Start from the initial position', icon: Plus, action: start },
    { title: 'My Games', hint: 'Open or review an imported game', icon: Files, action: games },
    { title: 'Opening Explorer', hint: 'Explore moves from Lichess Masters', icon: Compass, action: explore },
    { title: 'Saved analyses', hint: 'Reopen your analyses on this browser', icon: Bookmark, action: saved },
  ]
  return <fieldset className="analysis-menu" disabled={busy}>
    {resume && <button className="primary" onClick={resume}>Resume analysis</button>}
    <div className="analysis-input">
      <textarea aria-label="PGN or FEN" placeholder="Paste a PGN or FEN…" value={text}
        onChange={event => { setText(event.target.value); setError('') }}/>
      <button title="Open PGN or FEN file" aria-label="Open PGN or FEN file" onClick={() => input.current?.click()}><Upload size={18}/></button>
      <input hidden ref={input} type="file" accept=".pgn,.fen,.txt" onChange={async event => {
        const file = event.target.files?.[0]
        event.target.value = ''
        if (!file) return
        setError('')
        if (file.size > 1_000_000) { setError('Choose a file up to 1 MB.'); return }
        try { setText(await file.text()) } catch { setError('Could not open this file.') }
      }}/>
    </div>
    {error && <span role="alert">{error}</span>}
    <button className="primary" disabled={!text.trim() || !!error} onClick={() => load(text)}>{busy ? 'Loading…' : 'Load'}</button>
    {actions.map(({ title, hint, icon: Icon, action }) =>
      <button className="analysis-action" key={title} disabled={!action} onClick={action}>
        <Icon size={22}/><span><strong>{title}</strong><small>{hint}</small></span><ChevronRight size={16}/>
      </button>)}
  </fieldset>
}

export function Explorer({ api, fen, close, play }: {
  api: MastersApiClient; fen: string; close: () => void; play: (uci: string) => void
}) {
  const [result, setResult] = useState<MastersPosition | null>()
  useEffect(() => {
    let active = true
    api.getMasters(fen).then(data => { if (active) setResult(data) })
      .catch(() => { if (active) setResult(null) })
    return () => { active = false }
  }, [api, fen])
  return <>
    <button className="back" onClick={close}><ArrowLeft size={17}/> Back</button>
    <h2>{result?.opening?.name ?? 'Opening Explorer'}</h2>
    <small>Lichess Masters · {result ? result.total.toLocaleString() + ' games' : result === null ? 'Unavailable' : 'Loading…'}</small>
    {result && !result.moves.length && <p>No master games from this position.</p>}
    {result && !!result.moves.length && <div className="masters-list">
      <small>Move · games · white wins / draws / black wins</small>
      {result.moves.map(m => <button key={m.uci} onClick={() => play(m.uci)}>
        <strong>{m.san}</strong><small>{m.games.toLocaleString()}</small>
        <span>{m.white} / {m.draws} / {m.black}</span></button>)}
    </div>}
  </>
}
