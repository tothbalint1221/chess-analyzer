import { ChevronLeft, ChevronRight, RotateCcw } from 'lucide-react'

export interface FinishControlsProps {
  onRetry: () => void
  onPrevious: () => void
  onNext: () => void
  hasPrevious: boolean
  hasNext: boolean
  /** Disables every button, e.g. while a request is running. */
  busy?: boolean
}

/** Shown when a line is finished: retry it, or go to the previous or next line. */
export function FinishControls({ onRetry, onPrevious, onNext, hasPrevious, hasNext, busy = false }: FinishControlsProps) {
  return (
    <div className="finish">
      <button type="button" className="finish__retry" onClick={onRetry} disabled={busy}>
        <RotateCcw size={17} aria-hidden="true" /> Retry line
      </button>
      <div className="finish__nav">
        <button type="button" className="finish__previous" onClick={onPrevious} disabled={busy || !hasPrevious}>
          <ChevronLeft size={17} aria-hidden="true" /> Previous line
        </button>
        <button type="button" className="finish__next" onClick={onNext} disabled={busy || !hasNext}>
          Next line <ChevronRight size={17} aria-hidden="true" />
        </button>
      </div>
    </div>
  )
}
