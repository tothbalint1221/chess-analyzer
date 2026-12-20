import { Play } from 'lucide-react'
import type { ReviewOptions } from '../api/GamesApiClient'

export function ReviewControls({ options, change, busy, resume = false, onStart, label }: {
  options: ReviewOptions
  change: (next: ReviewOptions) => void
  busy: boolean
  resume?: boolean
  onStart: () => void
  label: string
}) {
  const hint = resume ? 'Continue review on this device' : undefined
  return <div className="review-controls">
    <label>Depth<select disabled={busy || resume} value={options.depth}
      onChange={e => change({ ...options, depth: Number(e.target.value) })}>
      {Array.from({ length: 26 }, (_, i) => <option key={i}>{i + 5}</option>)}
    </select></label>
    <label>Label style<select disabled={busy || resume} value={options.rules}
      onChange={e => change({ ...options, rules: e.target.value as ReviewOptions['rules'] })}>
      <option value="chesscom">Chess.com-style</option><option value="lichess">Lichess-style</option>
    </select></label>
    <button className="primary" disabled={busy} onClick={onStart} title={hint}
      aria-label={hint ? label + ' · ' + hint : undefined}><Play size={15}/>{label}</button>
  </div>
}
