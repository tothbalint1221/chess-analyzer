import { useState } from 'react'
import { Check, Moon, Sun, Monitor, RotateCcw } from 'lucide-react'
import { BOARD_STYLES, DEFAULT_SETTINGS, ENGINE_LIMITS, type EngineSettings, type Settings } from '../settings'
import { Board } from '../components/Board'
import { MoveLabelSettings } from '../games/MoveLabels'
import './analysis.css'

const accents = [
  ['Red', DEFAULT_SETTINGS.accent], ['Blue', '#2563d6'], ['Teal', '#087f76'],
  ['Purple', '#7551c8'], ['Slate', '#596779'], ['Green', '#388136'],
]
const themes = { dark: Moon, light: Sun, system: Monitor }
const actions = { flip: 'Flip board', restart: 'Restart line', hint: 'Show or hide next move' }
const switches = { coordinates: 'Board coordinates', highlights: 'Move highlights', arrows: 'Hint arrows', puzzleHints: 'Puzzle hints' }
const engineSwitches = { enabled: 'Stockfish', showLines: 'Engine lines', evalBar: 'Evaluation bar', bestMoveArrow: 'Best move arrow' }

interface Props {
  settings: Settings
  update: (patch: Partial<Settings>) => void
}

export function SettingsPage({ settings, update }: Props) {
  const [binding, setBinding] = useState<keyof typeof actions>()
  const [warning, setWarning] = useState('')
  const engine = settings.engine
  const setEngine = (patch: Partial<EngineSettings>) => update({ engine: { ...engine, ...patch } })
  return <section className="settings-page">
    <h1>Settings</h1>
    <p>Saved in your browser. Changes apply right away.</p>
    <div className="settings-grid">
      <div className="settings-column">
        <section className="card">
          <h2>Appearance</h2>
          <fieldset><legend>Theme</legend>
            <div className="choices">
              {(Object.keys(themes) as Array<keyof typeof themes>).map(theme => {
                const Icon = themes[theme]
                return <button key={theme} aria-pressed={settings.theme === theme}
                  onClick={() => update({ theme })}><Icon size={16}/>{theme}</button>
              })}
            </div>
          </fieldset>
          <fieldset><legend>Accent color</legend>
            <div className="choices swatches">{accents.map(([name, accent]) =>
              <button key={name} aria-label={name} title={name} style={{ backgroundColor: accent }}
                aria-pressed={settings.accent === accent} onClick={() => update({ accent })}>
                {settings.accent === accent && <Check size={18}/>}
              </button>)}</div>
          </fieldset>
          <fieldset><legend>Piece movement</legend>
            <div className="choices">{(['jump', 'slide'] as const).map(movement =>
              <button key={movement} aria-pressed={settings.movement === movement}
                onClick={() => update({ movement })}>{movement}</button>)}</div>
          </fieldset>
        </section>
        <section className="card">
          <h2>Keyboard shortcuts</h2>
          <p>Choose an action and press a letter or number. Esc cancels.</p>
          {(Object.keys(actions) as Array<keyof typeof actions>).map(action =>
            <div className="setting-row" key={action}>{actions[action]}
              <button aria-label={actions[action]} onClick={() => setBinding(action)}
                onBlur={() => { setBinding(undefined); setWarning('') }}
                onKeyDown={event => {
                  if (binding !== action || event.ctrlKey || event.metaKey || event.altKey) return
                  const key = event.key.toLowerCase()
                  if (key === 'escape') { event.currentTarget.blur(); return }
                  if (!/^[a-z0-9]$/.test(key)) return
                  event.preventDefault()
                  if (Object.entries(settings.shortcuts).some(([a, k]) => a !== action && k === key)) {
                    setWarning('This shortcut is already in use.')
                    return
                  }
                  update({ shortcuts: { ...settings.shortcuts, [action]: key } })
                  event.currentTarget.blur()
                }}>{binding === action ? 'Press key' : settings.shortcuts[action].toUpperCase()}</button>
            </div>)}
          {warning && <p role="alert">{warning}</p>}
        </section>
        <section className="card engine-options">
          <h2>Analysis</h2>
          {(Object.keys(engineSwitches) as Array<keyof typeof engineSwitches>).map(key =>
            <label className="setting-row" key={key}>{engineSwitches[key]}
              <input type="checkbox" role="switch" checked={engine[key]}
                disabled={key !== 'enabled' && !engine.enabled}
                onChange={event => setEngine({ [key]: event.target.checked })} />
            </label>)}
          {(['lines', 'depth'] as const).map(key =>
            <label className="setting-row" key={key}>{key === 'lines' ? 'Lines' : 'Depth'} <output>{engine[key]}</output>
              <input type="range" min={ENGINE_LIMITS[key][0]} max={ENGINE_LIMITS[key][1]} value={engine[key]}
                disabled={!engine.enabled} onChange={event => setEngine({ [key]: Number(event.target.value) })} />
            </label>)}
          <p>Keys on the analysis board: ← → step, ↑ start, ↓ last move, B back to before the engine line.</p>
        </section>
      </div>
      <div className="settings-column">
      <section className="card board-options">
        <h2>Chessboard</h2>
        <fieldset><legend>Board style</legend>
          <div className="choices styles">{BOARD_STYLES.map(({ id, name }) =>
            <button key={id} aria-pressed={settings.boardStyle === id} onClick={() => update({ boardStyle: id })}>
              <span data-board={id}/>{name}
            </button>)}</div>
        </fieldset>
        <fieldset><legend>Piece set</legend>
          <div className="choices">{(['classic', 'modern'] as const).map(pieces =>
            <button key={pieces} aria-pressed={settings.pieces === pieces}
              onClick={() => update({ pieces })}>{pieces}</button>)}</div>
        </fieldset>
        <div className="preview">
          <Board resizable={false} settings={settings} orientation="white" lastMove="e2e4" hint="e7e6"
            fen="rnbqkbnr/pppppppp/8/8/4P3/8/PPPP1PPP/RNBQKBNR b KQkq - 0 1" />
        </div>
        {(Object.keys(switches) as Array<keyof typeof switches>).map(key =>
          <label className="setting-row" key={key}>{switches[key]}
            <input type="checkbox" role="switch" checked={settings[key]}
              onChange={event => update({ [key]: event.target.checked })} />
          </label>)}
      </section>
      <MoveLabelSettings settings={settings} update={update}/>
      </div>
    </div>
    <button className="reset" onClick={() => update(DEFAULT_SETTINGS)}><RotateCcw size={16}/> Restore defaults</button>
  </section>
}
