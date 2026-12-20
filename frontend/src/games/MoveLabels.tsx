import type { ReviewedMove } from '../api/GamesApiClient'
import type { Settings } from '../settings'
import './moveLabels.css'

type Label = ReviewedMove['label']
const labels: Record<Label, [symbol: string, description: string, chessComOnly?: boolean]> = {
  brilliant: ['!!', 'Best move with a sacrifice', true],
  great: ['!', 'A uniquely strong move', true],
  best: ['★', 'Top engine choice'],
  excellent: ['✓✓', 'Almost as strong as the best move', true],
  good: ['✓', 'Solid move'],
  book: ['≡', 'Known opening move'],
  inaccuracy: ['?!', 'Small slip'],
  mistake: ['?', 'Significant loss of chances'],
  miss: ['×', 'Missed an opportunity', true],
  blunder: ['??', 'Major loss of chances'],
}

export function MoveBadge({ label }: { label: Label }) {
  return <b className="move-badge" data-label={label} title={label} aria-label={label}>{labels[label][0]}</b>
}

export function MoveLabelSettings({ settings, update }: {
  settings: Settings
  update: (patch: Partial<Settings>) => void
}) {
  return <section className="card move-label-settings">
    <h2>Move labels</h2>
    <p>Default style for new game reviews</p>
    <div className="choices">
      {(['chesscom', 'lichess'] as const).map(rule =>
        <button key={rule} aria-pressed={settings.reviewRules === rule}
          onClick={() => update({ reviewRules: rule })}>{rule === 'chesscom' ? 'Chess.com' : 'Lichess'}</button>)}
    </div>
    <ul>
      {(Object.keys(labels) as Label[]).map(label => {
        const [, description, chessComOnly] = labels[label]
        if (chessComOnly && settings.reviewRules === 'lichess') return null
        return <li key={label}><MoveBadge label={label}/>
          <span><strong>{label}</strong> · {description}</span></li>
      })}
    </ul>
    <label className="setting-row">Show labels on the board
      <input type="checkbox" role="switch" checked={settings.showMoveLabels}
        onChange={event => update({ showMoveLabels: event.target.checked })}/>
    </label>
    <label className="setting-row">Move animations
      <input type="checkbox" role="switch" checked={settings.moveAnimations}
        onChange={event => update({ moveAnimations: event.target.checked })}/>
    </label>
  </section>
}
