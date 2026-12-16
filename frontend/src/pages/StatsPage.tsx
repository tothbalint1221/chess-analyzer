import { useEffect, useMemo, useState } from 'react'
import { CircleCheck, ChartNoAxesColumn } from 'lucide-react'
import type { ApiClient, LineStats } from '../api'

interface Props {
  api: ApiClient
  rows?: LineStats[]
  onTrain: () => void
}

export function StatsPage({ api, rows, onTrain }: Props) {
  const [side, setSide] = useState('Both')
  const [names, setNames] = useState(new Map<string, { opening: string; line: string; moves?: string }>())
  useEffect(() => {
    let active = true
    api.getOpenings().then(catalog => {
      if (!active) return
      setNames(new Map(catalog.flatMap(o => o.lines.map(l =>
        [o.id + ':' + l.id, { opening: o.name, line: l.name, moves: l.pgn }] as const))))
    }).catch(() => { /* Keep saved scores readable by ID when the catalog is unavailable. */ })
    return () => { active = false }
  }, [api])

  const scores = useMemo(() => (rows ?? []).filter(row => side === 'Both' || row.color === side.toLowerCase())
    .sort((a, b) => Date.parse(b.last_played) - Date.parse(a.last_played)), [rows, side])
  const total = (key: 'attempts' | 'practice' | 'clean') => scores.reduce((sum, row) => sum + row[key], 0)
  return <section className="stats">
    <div className="heading">
      <h1>Stats</h1>
      <div className="side-filter" role="group" aria-label="Played as">
        {['Both', 'White', 'Black'].map(value => <button key={value} aria-pressed={side === value}
          className={side === value ? 'is-active' : ''} onClick={() => setSide(value)}>{value}</button>)}
      </div>
    </div>
    {!rows ? <p>Waiting for results…</p> : <>
      <div className="totals">
        <div>Completed<strong>{total('attempts')}</strong></div>
        <div>Partial runs<strong>{total('practice')}</strong></div>
        <div>Without errors or hints<strong>{total('clean')}</strong></div>
        <div>Checkmarks<strong>{scores.filter(s => s.checked).length}</strong></div>
      </div>
      <p className="stats-note">Partial runs count toward the total. Five clean runs in a row earn a permanent checkmark for that color.</p>
      {!scores.length ? <div className="no-results">
        <ChartNoAxesColumn size={34}/>
        <h2>No completed lines{side === 'Both' ? '' : ' as ' + side} yet</h2>
        <button className="primary" onClick={onTrain}>Opening trainer</button>
      </div> : <div className="score-list">
        <h2>Training by line</h2>
        {scores.map(row => {
          const key = row.opening_id + ':' + row.line_id
          const entry = names.get(key)
          return <article key={key + row.color}>
            <div className="score-name">
              <strong>{!entry && row.opening_id.startsWith('my-') ? 'Previous repertoire line'
                : (entry?.opening ?? row.opening_id) + ' · ' + (entry?.line ?? row.line_id)}</strong>
              {row.checked && <CircleCheck size={18} className="earned" aria-label="Mastered"/>}
              <small>{row.color === 'white' ? 'White' : 'Black'} · {new Date(row.last_played).toLocaleDateString()}</small>
              <p>{entry?.moves}</p>
            </div>
            <dl>{Object.entries({ Completed: row.attempts, Partial: row.practice, Clean: row.clean,
              Streak: row.streak, Best: row.best_streak }).map(([label, count]) =>
              <div key={label}><dt>{label}</dt><dd>{count}</dd></div>)}</dl>
          </article>
        })}
      </div>}
    </>}
  </section>
}
