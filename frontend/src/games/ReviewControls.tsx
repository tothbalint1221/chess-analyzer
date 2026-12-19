import { Play } from 'lucide-react'
import type { ReviewOptions } from '../api/GamesApiClient'

export function ReviewControls({ options, change, busy, onStart, label }: {
  options: ReviewOptions
  change: (next: ReviewOptions) => void
  busy: boolean
  onStart: () => void
  label: string
}) {
  return <div className="review-controls">
    <label>Depth<select disabled={busy} value={options.depth}
      onChange={e => change({ ...options, depth: Number(e.target.value) })}>
      {Array.from({ length: 26 }, (_, i) => <option key={i}>{i + 5}</option>)}
    </select></label>
    <label>Label style<select disabled={busy} value={options.rules}
      onChange={e => change({ ...options, rules: e.target.value as ReviewOptions['rules'] })}>
      <option value="chesscom">Chess.com-style</option><option value="lichess">Lichess-style</option>
    </select></label>
    <button className="primary" disabled={busy} onClick={onStart}><Play size={15}/>{label}</button>
  </div>
}
