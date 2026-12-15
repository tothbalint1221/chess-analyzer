import { useEffect, useMemo, useState } from 'react'
import { ChevronLeft, ChevronRight, Pause, Play, SkipBack, SkipForward } from 'lucide-react'
import { LinePreview, notation } from '../training/catalog'
import type { LineDetail } from '../api'

export interface Position { fen: string; lastMove?: string }

interface Props {
  line: LineDetail
  hover?: LineDetail
  active: boolean
  show: (position: Position) => void
}

export function LinePlayback({ line, hover, active, show }: Props) {
  const view = useMemo(() => new LinePreview(line.uci), [line])
  const [ply, setPly] = useState(line.moves)
  const [playing, setPlaying] = useState(false)
  const last = line.moves

  function seek(target: number) {
    setPlaying(false)
    setPly(Math.max(0, Math.min(last, target)))
  }

  useEffect(() => {
    if (hover && hover !== line) {
      setPlaying(false)
      show(new LinePreview(hover.uci).positions[hover.moves])
    } else show(view.positions[ply])
  }, [hover, line, ply, show, view])

  useEffect(() => {
    if (!active || ply === last) setPlaying(false)
    else if (playing) {
      const timer = window.setTimeout(() => setPly(ply + 1), 900)
      return () => window.clearTimeout(timer)
    }
  }, [playing, ply, last, active])

  useEffect(() => {
    if (!active) return
    const keys: Record<string, number> = { ArrowLeft: ply - 1, ArrowRight: ply + 1, Home: 0, End: last }
    function keydown(event: KeyboardEvent) {
      if (event.ctrlKey || event.altKey || event.metaKey || !Object.hasOwn(keys, event.key)) return
      if (event.target instanceof HTMLElement && event.target.matches('input,select,textarea,[contenteditable]')) return
      event.preventDefault()
      seek(keys[event.key])
    }
    window.addEventListener('keydown', keydown)
    return () => window.removeEventListener('keydown', keydown)
  }, [active, ply, last])

  return <section className="playback" aria-label="Line preview">
    <div className="transport">
      <strong>Preview · {ply}/{last}</strong>
      <button aria-label="First position" disabled={!ply} onClick={() => seek(0)}><SkipBack/></button>
      <button aria-label="Previous move" disabled={!ply} onClick={() => seek(ply - 1)}><ChevronLeft/></button>
      <button aria-label={playing ? 'Pause' : 'Play'} onClick={() => {
        if (ply === last) setPly(0)
        setPlaying(!playing)
      }}>{playing ? <Pause/> : <Play/>}</button>
      <button aria-label="Next move" disabled={ply === last} onClick={() => seek(ply + 1)}><ChevronRight/></button>
      <button aria-label="Last position" disabled={ply === last} onClick={() => seek(last)}><SkipForward/></button>
    </div>
    <div className="score">{view.positions.slice(1).map(({ san }, i) =>
      <button key={i} aria-current={ply === i + 1 ? 'step' : undefined}
        onClick={() => seek(i + 1)}>{i % 2 ? san : notation(i, san)}</button>)}</div>
  </section>
}
