import { useEffect, useState } from 'react'
import type { ApiClient, Color, LineSummary, OpeningSummary, StartRequest, StartResponse } from '../api'

const MAX_DEPTH = 20
const COLORS: { value: Color; label: string }[] = [
  { value: 'white', label: 'White' },
  { value: 'black', label: 'Black' },
]

/** Display names of the chosen opening and line, for the training title. */
export interface TrainingNames {
  opening: string
  line: string
}

export interface OpeningPickerProps {
  api: ApiClient
  onStart: (session: StartResponse, settings: StartRequest, names: TrainingNames) => void
  /** Called when the user picks a color, e.g. to turn the preview board. */
  onColorChange?: (color: Color) => void
}

function maxDepth(line: LineSummary | undefined): number {
  return line ? Math.min(MAX_DEPTH, line.moves) : 1
}

function errorMessage(error: unknown): string {
  return error instanceof Error ? error.message : 'Something went wrong'
}

/** Choose opening, line, color and depth, then start a training session. */
export function OpeningPicker({ api, onStart, onColorChange }: OpeningPickerProps) {
  const [openings, setOpenings] = useState<OpeningSummary[]>([])
  const [openingId, setOpeningId] = useState('')
  const [lineId, setLineId] = useState('')
  const [color, setColor] = useState<Color>('white')
  const [depth, setDepth] = useState(1)
  const [starting, setStarting] = useState(false)
  const [error, setError] = useState<string | null>(null)

  const opening = openings.find((item) => item.id === openingId)
  const line = opening?.lines.find((item) => item.id === lineId)

  function selectLine(next: LineSummary | undefined) {
    setLineId(next?.id ?? '')
    setDepth(maxDepth(next))
  }

  function selectColor(next: Color) {
    setColor(next)
    onColorChange?.(next)
  }

  function selectOpening(next: OpeningSummary | undefined) {
    setOpeningId(next?.id ?? '')
    selectLine(next?.lines[0])
  }

  useEffect(() => {
    let active = true
    api
      .getOpenings()
      .then((loaded) => {
        if (!active) return
        setOpenings(loaded)
        selectOpening(loaded[0])
      })
      .catch((reason) => active && setError(errorMessage(reason)))
    return () => {
      active = false
    }
  }, [api])

  async function start() {
    if (!opening || !line) return
    const settings: StartRequest = { opening_id: opening.id, line_id: line.id, color, depth }
    setStarting(true)
    setError(null)
    try {
      onStart(await api.startTraining(settings), settings, { opening: opening.name, line: line.name })
    } catch (reason) {
      setError(errorMessage(reason))
    } finally {
      setStarting(false)
    }
  }

  return (
    <section className="picker">
      <h2 className="picker__title">Training setup</h2>

      <label className="picker__field">
        <span className="picker__label">Opening</span>
        <select
          className="picker__select"
          name="opening"
          value={openingId}
          onChange={(event) => selectOpening(openings.find((item) => item.id === event.target.value))}
        >
          {openings.map((item) => (
            <option key={item.id} value={item.id}>
              {item.name}
            </option>
          ))}
        </select>
      </label>

      <label className="picker__field">
        <span className="picker__label">Line</span>
        <select
          className="picker__select"
          name="line"
          value={lineId}
          onChange={(event) => selectLine(opening?.lines.find((item) => item.id === event.target.value))}
        >
          {opening?.lines.map((item) => (
            <option key={item.id} value={item.id}>
              {item.name}
            </option>
          ))}
        </select>
      </label>

      <div className="picker__field">
        <span className="picker__label">Your color</span>
        <div className="picker__colors" role="group" aria-label="Your color">
          {COLORS.map((item) => (
            <button
              key={item.value}
              type="button"
              className={item.value === color ? 'picker__color is-active' : 'picker__color'}
              aria-pressed={item.value === color}
              onClick={() => selectColor(item.value)}
            >
              {item.label}
            </button>
          ))}
        </div>
      </div>

      <label className="picker__field">
        <span className="picker__label">
          Depth <span className="picker__depth-value">{depth}</span>
        </span>
        <input
          className="picker__depth"
          type="range"
          name="depth"
          min={1}
          max={maxDepth(line)}
          value={depth}
          onChange={(event) => setDepth(Number(event.target.value))}
        />
      </label>

      <button type="button" className="picker__start" disabled={!line || starting} onClick={start}>
        Start training
      </button>

      {error && (
        <p className="picker__error" role="alert">
          {error}
        </p>
      )}
    </section>
  )
}
