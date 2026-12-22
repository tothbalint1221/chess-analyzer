import { useEffect, useState } from 'react'
import { ArrowRight, CalendarDays, Repeat2, Timer } from 'lucide-react'
import type { CycleStats, WoodpeckerApiClient, WoodpeckerSet, WoodpeckerState } from '../api/WoodpeckerApiClient'

interface Props {
  api: WoodpeckerApiClient
  state: WoodpeckerState
  sets: WoodpeckerSet[]
  busy: boolean
  begin: (setId?: string) => void
}

function duration(seconds: number) {
  const s = Math.round(seconds)
  return s >= 3600 ? Math.floor(s / 3600) + 'h ' + Math.floor(s % 3600 / 60) + 'm'
    : s >= 60 ? Math.floor(s / 60) + 'm ' + s % 60 + 's' : s + 's'
}

function accuracy(solved: number, done: number) {
  return done ? (100 * solved / done).toFixed(1) + '%' : '–'
}

function CycleHistory({ api, runId }: { api: WoodpeckerApiClient; runId: number }) {
  const [rows, setRows] = useState<CycleStats[]>()
  const [failed, setFailed] = useState(false)
  const [version, retry] = useState(0)
  useEffect(() => {
    let cancelled = false
    api.woodpeckerStats(runId).then(data => {
      if (!cancelled) setRows(data.cycles)
    }).catch(() => { if (!cancelled) setFailed(true) })
    return () => { cancelled = true }
  }, [api, runId, version])

  return <section className="card wp-history">
    <h2>Cycle history</h2>
    {failed ? <button onClick={() => { setFailed(false); retry(n => n + 1) }}>Retry loading statistics</button>
      : !rows ? <p>Loading statistics…</p>
      : <div><table>
        <thead><tr>{['Cycle', 'Days', 'Puzzles', 'Accuracy', 'Time', 'Per puzzle', 'Pace change'].map(
          title => <th key={title}>{title}</th>)}</tr></thead>
        <tbody>{rows.map((row, i) => {
          const previous = rows[i - 1]?.avg_seconds
          const faster = previous && row.avg_seconds != null ? Math.round((1 - row.avg_seconds / previous) * 100) : null
          return <tr key={row.number}>
            <th scope="row">{row.number}</th><td>{row.actual_days ?? '–'} / {row.planned_days}</td>
            <td>{row.done} / {row.total}</td><td>{accuracy(row.solved, row.done)}</td>
            <td>{duration(row.seconds)}</td><td>{row.avg_seconds == null ? '–' : duration(row.avg_seconds)}</td>
            <td>{faster == null ? '–' : faster === 0 ? 'Same' : Math.abs(faster) + (faster > 0 ? '% faster' : '% slower')}</td>
          </tr>
        })}</tbody>
      </table></div>}
  </section>
}

export function WoodpeckerDashboard({ api, state, sets, busy, begin }: Props) {
  const { cycle, status } = state
  const resting = status === 'resting'
  const finished = status === 'finished'
  const current = sets.find(set => set.id === state.run?.set_id)
  return <div className="wp-dashboard">
    {cycle && <section className="card wp-current">
      <div className="wp-kicker"><Repeat2 size={17}/> Cycle {cycle.number} of 7</div>
      <h2>{finished ? state.run?.end_reason === 'empty_cycle' ? 'Training ended without attempts this cycle' : 'Training complete'
        : resting ? 'Time for a break' : current?.title ?? 'Your training'}</h2>
      <div className="wp-track">
        <progress value={cycle.done} max={Math.max(1, cycle.total)} aria-label="Cycle progress"/>
        <strong>{cycle.done} / {cycle.total}</strong>
      </div>
      <div className="wp-metrics">
        <span>Unaided accuracy<b>{accuracy(cycle.solved, cycle.done)}</b></span>
        <span>Time spent<b>{duration(cycle.seconds)}</b></span>
        <span>{status === 'solving' ? 'Daily target' : 'Solved'}<b>{state.daily_target ?? cycle.solved}</b></span>
      </div>
      {resting && <p>Rest for 1–7 days after {new Date(cycle.finished_at ?? cycle.deadline).toLocaleDateString()}.
        The next cycle repeats all {cycle.done} attempted puzzles, including misses.</p>}
      {status === 'solving' && <p>Cycle ends {new Date(cycle.deadline).toLocaleString()}.</p>}
      {!finished && <button className="primary" disabled={busy} onClick={() => begin()}>
        {resting ? 'Start cycle ' + (cycle.number + 1) : 'Continue training'} <ArrowRight size={18}/></button>}
    </section>}
    {!cycle && <section className="card wp-method">
      <div className="wp-kicker"><Repeat2 size={18}/> The method</div>
      <h2>Same puzzles. Faster recognition.</h2>
      <p><CalendarDays/>Start with 28 days. Only puzzles you attempt carry over, including mistakes.</p>
      <p><Repeat2/>Rest for 1–7 days. Repeat in the same order, aiming to halve your time.</p>
      <p><Timer/>Finish a full cycle in one day or complete seven cycles. Your puzzle rating stays unchanged.</p>
    </section>}
    {(!cycle || finished) && <div className="wp-sets">
      {!sets.length && <p className="card">No training sets available yet.</p>}
      {sets.map(set => <section key={set.id} className="card wp-set">
        <div className="wp-kicker">Training set · v{set.version}</div>
        <h2>{set.title}</h2>
        <strong>{set.size.toLocaleString()} <small>puzzles</small></strong>
        <div className="wp-levels">{Object.entries(set.levels).map(([label, count]) =>
          <span key={label} style={{ flexGrow: count }} title={label + ' ' + count}/>)}</div>
        <div className="wp-labels">{Object.entries(set.levels).map(([label, count]) =>
          <span key={label}>{label} <b>{count}</b></span>)}</div>
        <button className="primary" disabled={busy} onClick={() => begin(set.id)}>
          {finished ? 'Start a new run' : 'Start training'} <ArrowRight size={18}/></button>
      </section>)}
    </div>}
    {state.run && <CycleHistory key={state.run.id} api={api} runId={state.run.id}/>}
  </div>
}
