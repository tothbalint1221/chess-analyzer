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

/** Drawn glyphs: the same on every system, unlike ★ ✓ or a font's question marks. */
const icons: Partial<Record<Label, string>> = {
  best: 'M10 3.6l1.95 4.1 4.45.55-3.27 3.08.84 4.42L10 13.58l-3.97 2.17.84-4.42L3.6 8.25l4.45-.55z',
  excellent: 'M3 9h3v7H3zM7 9l3-5c1-1 2 0 2 1v3h3q2 0 1.5 2l-1.2 5q-.2 1-2 1H7z',
  good: 'M5.2 10.3l3.3 3.3 6.3-6.9',
  book: 'M4.6 5.6c1.9-.7 3.9-.5 5.4.9v8.1c-1.5-1.3-3.5-1.5-5.4-.8zM15.4 5.6c-1.9-.7-3.9-.5-5.4.9v8.1c1.5-1.3 3.5-1.5 5.4-.8z',
  miss: 'M6.4 6.4l7.2 7.2M13.6 6.4l-7.2 7.2',
}
const filled: Partial<Record<Label, boolean>> = { best: true, excellent: true }

export function MoveBadge({ label }: { label: Label }) {
  const icon = icons[label]
  return <b className="move-badge" data-label={label} title={label} aria-label={label}>
    <svg viewBox="0 0 20 20" aria-hidden="true">
      <circle className="badge-disc" cx="10" cy="10" r="9"/>
      {icon
        ? <path className={filled[label] ? 'badge-fill' : 'badge-stroke'} d={icon}/>
        : <text x="10" y="10.4">{labels[label][0]}</text>}
    </svg>
  </b>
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
    <label className="setting-row">Show labels on the board and move list
      <input type="checkbox" role="switch" checked={settings.showMoveLabels}
        onChange={event => update({ showMoveLabels: event.target.checked })}/>
    </label>
    <label className="setting-row">Piece icons in move lists
      <input type="checkbox" role="switch" checked={settings.figurineNotation}
        onChange={event => update({ figurineNotation: event.target.checked })}/>
    </label>
    <label className="setting-row">Move animations
      <input type="checkbox" role="switch" checked={settings.moveAnimations}
        onChange={event => update({ moveAnimations: event.target.checked })}/>
    </label>
  </section>
}
