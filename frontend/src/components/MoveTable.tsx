import { useLayoutEffect, useRef, type ReactNode } from 'react'
import { classicPieces } from './classicPieces'
import './moveTable.css'

const roles: Record<string, string> = { N: 'knight', B: 'bishop', R: 'rook', Q: 'queen', K: 'king' }

export function Notation({ san }: { san: string }) {
  const index = san.search(/[NBRQK]/)
  if (index < 0) return <>{san}</>
  const letter = san[index]
  return <>{san.slice(0, index)}<span className="san-piece"
    style={{ maskImage: 'var(--white-' + roles[letter] + ')' }}>{letter}</span>{san.slice(index + 1)}</>
}

interface Props {
  moves: string[]
  ply: number
  startFen?: string
  onSelect?: (ply: number) => void
  badge?: (index: number) => ReactNode
  alternatives?: (index: number) => ReactNode
}

export function MoveTable({ moves, ply, startFen, onSelect, badge, alternatives }: Props) {
  const ref = useRef<HTMLOListElement>(null)
  const fields = startFen?.split(' ')
  const offset = fields?.[1] === 'b' ? 1 : 0
  const first = Number(fields?.[5] ?? 1)
  useLayoutEffect(() => {
    const list = ref.current!
    function follow() {
      if (!ply) { list.scrollTop = 0; return }
      const row = list.querySelector('[aria-current=true]')?.getBoundingClientRect()
      if (!row) return
      const area = list.getBoundingClientRect()
      if (row.top < area.top) list.scrollTop += row.top - area.top
      else if (row.bottom > area.bottom) list.scrollTop += row.bottom - area.bottom
    }
    follow()
    if (typeof ResizeObserver === 'undefined') return
    const observer = new ResizeObserver(follow)
    observer.observe(list)
    return () => observer.disconnect()
  }, [ply, moves.length, startFen])

  function cell(i: number) {
    if (!moves[i]) return <div/>
    const content = <><Notation san={moves[i]}/>{badge?.(i)}</>
    return <div className="move-cell">
      {onSelect ? <button className="move" aria-current={ply === i + 1} onClick={() => onSelect(i + 1)}>{content}</button>
        : <span className="move" aria-current={ply === i + 1}>{content}</span>}
      {alternatives?.(i)}
    </div>
  }
  return <ol ref={ref} className="move-list" aria-label="Moves" style={classicPieces}>
    {Array.from({ length: moves.length ? Math.ceil((moves.length + offset) / 2) : 0 }, (_, row) =>
      <li key={row}><small>{first + row}.</small>{cell(row * 2 - offset)}{cell(row * 2 + 1 - offset)}</li>)}
  </ol>
}
