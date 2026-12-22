import { useLayoutEffect, useState, type RefObject } from 'react'
import { BoardAnnotations, geometry, orient, type Mark } from './BoardAnnotations'
import './annotations.css'

type Side = 'white' | 'black'
type Props = { board: RefObject<HTMLDivElement | null>; orientation: Side }

function hit(board: HTMLElement, event: PointerEvent, side: Side) {
  const rect = board.getBoundingClientRect()
  const file = Math.floor(8 * (event.clientX - rect.left) / rect.width)
  const row = Math.floor(8 * (event.clientY - rect.top) / rect.height)
  if (file >= 0 && file < 8 && row >= 0 && row < 8) return orient(row * 8 + file, side)
}

// A single filled path keeps the head attached, even with multiple boards on screen.
function shape(mark: Mark, side: Side) {
  const { x, y, dx, dy, corner } = geometry(mark, side)
  const key = mark.from + '-' + mark.to
  if (!dx && !dy) return <rect key={key} className={mark.ink} x={100 * x} y={100 * y} width={100} height={100}/>
  const origin = 'translate(' + (100 * x + 50) + ' ' + (100 * y + 50) + ')'
  if (corner) {
    const i = Math.sign(dx), j = Math.sign(dy)
    const axes = corner.y === y ? [i, 0, 0, j] : [0, j, i, 0]
    return <path key={key} className={mark.ink} transform={origin + ' matrix(' + axes.join(' ') + ' 0 0)'}
      d="M25 -10 H210 V60 H226 L200 100 L174 60 H190 V10 H25 Z"/>
  }
  const length = Math.hypot(dx, dy) * 100
  const angle = Math.atan2(dy, dx) * 180 / Math.PI
  return <path key={key} className={mark.ink} transform={origin + ' rotate(' + angle + ')'}
    d={`M25 -10 H${length-40} V-26 L${length} 0 l-40 26 V10 H25 Z`}/>
}

export function AnnotationLayer({ board, orientation }: Props) {
  const [model] = useState(() => new BoardAnnotations())
  const [marks, render] = useState<readonly Mark[]>([])
  useLayoutEffect(() => {
    const target = board.current!
    let active: { pointer: number; mark: Mark; hover?: number } | undefined
    function cancel() {
      active = undefined
      render(model.current)
    }
    function start(event: PointerEvent) {
      if (event.button === 0) {
        model.clear()
        cancel()
        return
      }
      if (event.button !== 2) return
      const from = hit(target, event, orientation)
      if (from === undefined) return
      event.preventDefault()
      const mark: Mark = { from, to: from,
        ink: event.shiftKey ? 'yellow' : event.altKey ? 'blue' : event.ctrlKey ? 'red' : 'green' }
      active = { pointer: event.pointerId, mark, hover: from }
      target.setPointerCapture(event.pointerId)
      render(model.preview(mark))
    }
    function drag(event: PointerEvent) {
      if (!active || active.pointer !== event.pointerId) return
      const to = hit(target, event, orientation)
      if (event.type === 'pointerup') {
        if (to !== undefined) model.toggle({ ...active.mark, to })
        cancel()
      } else if (active.hover !== to) {
        active.hover = to
        render(to === undefined ? model.current : model.preview({ ...active.mark, to }))
      }
    }
    const controller = new AbortController()
    const options = { capture: true, signal: controller.signal }
    target.addEventListener('pointerdown', start, options)
    target.addEventListener('contextmenu', event => event.preventDefault(), options)
    target.addEventListener('pointermove', drag, options)
    target.addEventListener('pointerup', drag, options)
    target.addEventListener('lostpointercapture', cancel, options)
    target.addEventListener('pointercancel', cancel, options)
    window.addEventListener('blur', cancel, options)
    render(model.current)
    return () => controller.abort()
  }, [board, orientation, model])
  return <>
    <svg className="board-annotations" aria-hidden="true" viewBox="0 0 800 800">
      {marks.map(mark => mark.from === mark.to && shape(mark, orientation))}
    </svg>
    <svg className="board-annotations annotation-arrows" aria-hidden="true" viewBox="0 0 800 800">
      {marks.map(mark => mark.from !== mark.to && shape(mark, orientation))}
    </svg>
  </>
}
