import { ArrowRight, SlidersHorizontal } from 'lucide-react'
import type { PuzzleCatalog, PuzzleFilter } from '../api/PuzzleApiClient'
import { themeName } from './PuzzleLine'

interface Props {
  catalog: PuzzleCatalog
  filter: PuzzleFilter
  change: (filter: PuzzleFilter) => void
  start: () => void
  busy: boolean
}

export function PuzzlePicker({ catalog, filter, change, start, busy }: Props) {
  const selected = filter.themes
  const mine = filter.include === 'mine'
  function toggle(key: string) {
    change({ ...filter, themes: selected.includes(key) ? selected.filter(t => t !== key) : [...selected, key] })
  }
  return <form className="card puzzle-picker" onSubmit={e => { e.preventDefault(); start() }}>
    <h2><SlidersHorizontal size={19}/> Custom puzzles</h2>
    <div className="puzzle-filters">
      <label>Include
        <select value={filter.include} onChange={e => change({ ...filter, include: e.target.value as PuzzleFilter['include'] })}>
          <option value="all">All puzzles</option>
          <option value="failed">Failed puzzles</option>
          <option value="mine" disabled>From my games (coming soon)</option>
        </select>
      </label>
      <label>Rating range
        <span>
          <input type="number" aria-label="Minimum rating" min={0} max={filter.rating_max} required
            value={filter.rating_min} onChange={e => change({ ...filter, rating_min: Number(e.target.value) })}/>
          – <input type="number" aria-label="Maximum rating" min={filter.rating_min} max={4000} required
            value={filter.rating_max} onChange={e => change({ ...filter, rating_max: Number(e.target.value) })}/>
        </span>
      </label>
    </div>
    <div className="puzzle-columns"><strong>Select themes</strong><span>My score</span></div>
    <div className="puzzle-themes">
      <label><input type="checkbox" checked={!selected.length} onChange={() => change({ ...filter, themes: [] })}/>All themes</label>
      {catalog.themes.map(t => <label key={t.key}>
        <input type="checkbox" checked={selected.includes(t.key)} onChange={() => toggle(t.key)}/>
        {themeName(t.key)} <small>{t.count.toLocaleString()}</small>
        <b>{t.attempts ? Math.round(100 * t.solved / t.attempts) : 0}%</b>
      </label>)}
    </div>
    <button className="primary" disabled={busy || mine}>{busy ? 'Loading…' : 'Start training'} <ArrowRight size={18}/></button>
  </form>
}
