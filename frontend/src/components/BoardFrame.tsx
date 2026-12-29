import { BoardWidth } from './BoardResize'
import type { ReactNode } from 'react'
import { ArrowDownUp, ChartSpline, Volume2, VolumeX } from 'lucide-react'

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
  const muteLabel = sound ? 'Mute sounds' : 'Enable sounds'
  return <div className="table">
    <div className="board-tools">
      {onAnalyze && <button className="analyze-position" disabled={busy} onClick={onAnalyze}><ChartSpline size={17}/> Analyze</button>}
      <button onClick={onSound} aria-label={muteLabel} title={muteLabel}>
        {sound ? <Volume2 size={17}/> : <VolumeX size={17}/>}
      </button>
      <button onClick={onFlip} aria-label="Flip board" title="Flip board"><ArrowDownUp size={17}/></button>
    </div>
    <BoardWidth.Provider value={setWidth}>{children}</BoardWidth.Provider>
    {active && <div className="full-controls">
      <span role="status">{message}</span>
      <button disabled={busy} onClick={done ? onRetry : onHint}>{continuing ? 'Back to line' : done ? 'Retry line' : 'Hint'}</button>
    </div>}
  </div>
}
