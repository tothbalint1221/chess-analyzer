import type { Color } from '@lichess-org/chessground/types'
import './promotion.css'

const choices = { q: 'Queen', r: 'Rook', b: 'Bishop', n: 'Knight' } as const
type Promotion = keyof typeof choices

interface Props {
  move: string
  orientation: Color
  close: (piece?: Promotion) => void
}

export function PromotionMenu({ move, orientation, close }: Props) {
  const file = move.charCodeAt(2) - 97
  const column = orientation === 'white' ? file : 7 - file
  const color = move[3] === '8' ? 'white' : 'black'
  const top = color === orientation
  return <div className="promotion-overlay" role="dialog" aria-label="Promote pawn"
    onContextMenu={event => event.preventDefault()}
    onClick={event => { if (event.target === event.currentTarget) close() }}
    onKeyDown={event => {
      event.stopPropagation()
      const key = event.key.toLowerCase()
      if (key === 'escape') close()
      else if (!event.ctrlKey && !event.altKey && !event.metaKey && Object.hasOwn(choices, key))
        close(key as Promotion)
    }}>
    <div className="promotion-choices" style={{ left: column * 12.5 + '%',
      top: top ? 0 : '50%', flexDirection: top ? 'column' : 'column-reverse' }}>
      {Object.entries(choices).map(([key, name]) =>
        <button key={key} type="button" title={name + ' (' + key.toUpperCase() + ')'}
          autoFocus={key === 'q'} aria-label={'Promote to ' + name.toLowerCase()}
          onClick={() => close(key as Promotion)}
          style={{ backgroundImage: 'var(--' + color + '-' + name.toLowerCase() + ')' }}/>)}
    </div>
  </div>
}
