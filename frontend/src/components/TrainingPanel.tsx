import { ArrowLeft, RotateCcw, CircleCheck, Info, Eye, EyeOff, ArrowRight } from 'lucide-react'
import type { StartRequest, StartResponse } from '../api'

export interface Training {
  settings: StartRequest
  names: { opening: string; line: string }
  state: StartResponse
  moves: string[]
  lastMove?: string
  feedback?: string
  hint?: string
  hintName?: string
}

interface Props {
  training: Training
  busy: boolean
  onRestart: () => void
  onHint: () => void
  onNext: () => void
  onExit: () => void
}

export function TrainingPanel({ training, busy, onRestart, onExit, onHint, onNext }: Props) {
  const { names, state, moves, settings, feedback } = training
  return (
    <section className="training">
      <button className="back" onClick={onExit} disabled={busy}><ArrowLeft size={16}/> Training setup</button>
      <div>
        <h2>{names.opening}</h2>
        <p>{names.line}</p>
      </div>
      <div>
        <div className="counter">Line progress <span>{moves.length} / {settings.depth}</span></div>
        <progress value={moves.length} max={settings.depth} />
      </div>
      <div className="moves">
        {moves.length === 0 && <span>Play the first move on the board.</span>}
        {moves.map((move, i) => <span key={i}>
          {i % 2 === 0 && <small>{1 + i / 2}.</small>}{move}
        </span>)}
      </div>
      <div role="status" className={feedback ? 'notice warning' : 'notice'}>
        {feedback ? <Info size={19}/> : <CircleCheck size={19}/>}
        {feedback ?? (state.done ? 'Line complete' : busy ? 'Checking move…' : 'Your turn')}
      </div>
      {state.done
        ? <button className="primary" onClick={onNext} disabled={busy}>Next line <ArrowRight size={17}/></button>
        : <button className="primary" onClick={onHint} disabled={busy}>
            {training.hint ? <><EyeOff size={17}/> Hide move · {training.hintName}</> : <><Eye size={17}/> Show next move</>}
          </button>}
      <button className="restart" onClick={onRestart} disabled={busy}>
        <RotateCcw size={17}/> {state.done ? 'Practice again' : 'Restart line'}
      </button>
    </section>
  )
}
