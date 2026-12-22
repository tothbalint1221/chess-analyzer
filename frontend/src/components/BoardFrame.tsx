import { useRef, type ReactNode } from 'react'
import { ArrowDownUp, ChartSpline, Volume2, VolumeX } from 'lucide-react'

const WIDTH_KEY = 'chess-analyzer.boardWidth'

export function savedWidth() {
  try {
    const value = Number(localStorage.getItem(WIDTH_KEY))
    if (Number.isFinite(value) && value >= 400) return value
  } catch { /* The board still works without local storage. */ }
}

interface Props {
  children: ReactNode
  sound: boolean
  onSound: () => void
  onAnalyze?: () => void
  setWidth: (value: number) => void
  continuing?: boolean
  onFlip: () => void
  onHint: () => void
  onRetry: () => void
  active: boolean
  busy: boolean
  done: boolean
  message: string
}

export function BoardFrame({ children, setWidth, onAnalyze, continuing, sound, onSound, onFlip, onHint, onRetry, active, busy, done, message }: Props) {
  const frame = useRef<HTMLDivElement>(null)
  const drag = useRef<{ x: number; y: number; width: number } | null>(null)
  function resize(value: number) {
    const workspace = frame.current!.parentElement!
    const available = workspace.clientWidth - parseFloat(getComputedStyle(workspace).paddingLeft)
    const max = Math.min(window.innerHeight * 0.9, available - 350)
    setWidth(Math.round(Math.max(400, Math.min(value, max))))
  }

  function remember() {
    try {
      localStorage.setItem(WIDTH_KEY, String(Math.round(frame.current!.getBoundingClientRect().width)))
    } catch { /* Resizing remains available for this visit. */ }
  }

  const muteLabel = sound ? 'Mute sounds' : 'Enable sounds'
  return <div ref={frame} className="table">
    <div className="board-tools">
      {onAnalyze && <button className="analyze-position" disabled={busy} onClick={onAnalyze}><ChartSpline size={17}/> Analyze</button>}
      <button onClick={onSound} aria-label={muteLabel} title={muteLabel}>
        {sound ? <Volume2 size={17}/> : <VolumeX size={17}/>}
      </button>
      <button onClick={onFlip} aria-label="Flip board" title="Flip board"><ArrowDownUp size={17}/></button>
    </div>
    {children}
    {active && <div className="full-controls">
      <span role="status">{message}</span>
      <button disabled={busy} onClick={done ? onRetry : onHint}>{continuing ? 'Back to line' : done ? 'Retry line' : 'Hint'}</button>
    </div>}
    <button className="resize-board" title="Drag to resize board" aria-label="Resize board"
      onPointerDown={event => {
        event.currentTarget.setPointerCapture(event.pointerId)
        drag.current = { x: event.clientX, y: event.clientY, width: frame.current!.getBoundingClientRect().width }
      }}
      onPointerMove={event => {
        const start = drag.current
        if (!start) return
        const dx = event.clientX - start.x
        const dy = event.clientY - start.y
        resize(start.width + (Math.abs(dx) > Math.abs(dy) ? dx : dy))
      }}
      onLostPointerCapture={() => { drag.current = null; remember() }}
      onKeyDown={event => {
        if (!['ArrowRight', 'ArrowUp', 'ArrowLeft', 'ArrowDown'].includes(event.key)) return
        event.preventDefault()
        resize(frame.current!.clientWidth + (['ArrowRight', 'ArrowDown'].includes(event.key) ? 24 : -24))
      }}
      onKeyUp={remember}
    />
  </div>
}
