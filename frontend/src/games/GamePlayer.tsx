import { useEffect, useMemo, useRef, useState } from 'react'
import { DEFAULT_POSITION } from 'chess.js'
import { ArrowLeft, ArrowDownUp, ChevronFirst, ChevronLast, ChevronLeft, ChevronRight, Microscope } from 'lucide-react'
import type { GamesApiClient, ReviewOptions, SavedGame, GameReview } from '../api/GamesApiClient'
import type { Settings } from '../settings'
import { Board } from '../components/Board'
import { ReviewSummary } from './ReviewSummary'
import { ReviewControls } from './ReviewControls'
import { useGameReview } from './useGameReview'
import { advance, clockText, replay, running, score, statusText, type Position } from './review'
import { MoveBadge } from './MoveLabels'
import { MoveEffects } from './MoveEffects'
import { Lightbulb } from 'lucide-react'
import { hasIdeaBadge, MoveOrder } from './MoveOrder'

interface Props {
  api: GamesApiClient
  id: string
  settings: Settings
  options: ReviewOptions
  change: (options: ReviewOptions) => void
  back: () => void
  onAnalyze: (moves: string[]) => void
}

export function GamePlayer(props: Props) {
  const { game, review, error, reload, start, starting } = useGameReview(props.api, props.id)
  const status = review ?? game?.review
  return <section className="games-page">
    <div className="heading"><button className="back" onClick={props.back}><ArrowLeft size={17}/> My games</button>
      {game && <span>{game.white} vs {game.black} · {game.result}</span>}
    </div>
    {error && <div role="alert">{error}<button onClick={reload}>Reload</button></div>}
    {!game && !error && <p>Loading game…</p>}
    {game && <Replay game={game} review={review} settings={props.settings} onAnalyze={props.onAnalyze}>
      <ReviewControls options={props.options} change={props.change}
        busy={starting || running(status)} onStart={() => start(props.options)}
        label={starting ? 'Starting…' : running(status) ? statusText(status) : status?.status === 'done' ? 'Review again' : 'Review game'}/>
      {running(status) && <progress aria-label="Review progress" max={1} value={status!.progress}/>}
      {status?.status === 'failed' && <p role="alert">Review stopped. Check Stockfish and try again.</p>}
    </Replay>}
  </section>
}

function Replay({ game, review, settings, onAnalyze, children }: Pick<Props, 'settings' | 'onAnalyze'> & {
  game: SavedGame; review?: GameReview; children: React.ReactNode
}) {
  const positions = useMemo(() => {
    try { return replay(game) } catch { return [] }
  }, [game])
  const [ply, setPly] = useState(0)
  const [variation, setVariation] = useState<Position[]>([])
  const returnPly = useRef(0)
  const [orientation, flip] = useState(game.user_color ?? 'white')
  const current = useRef<HTMLButtonElement>(null)
  const end = positions.length - 1
  const position = variation.at(-1) ?? positions[ply]
  const detail = review?.moves[ply - 1]
  function go(index: number) {
    setVariation([])
    setPly(Math.max(0, Math.min(end, index)))
  }
  function previous() {
    if (variation.length) setVariation(variation.slice(0, -1))
    else go(ply - 1)
  }

  useEffect(() => {
    const button = current.current
    const list = button?.parentElement
    if (!button || !list) return
    const row = button.getBoundingClientRect()
    const area = list.getBoundingClientRect()
    if (row.top < area.top) list.scrollTop += row.top - area.top
    else if (row.bottom > area.bottom) list.scrollTop += row.bottom - area.bottom
  }, [ply, review?.status])
  useEffect(() => {
    function key(e: KeyboardEvent) {
      if (e.altKey || e.ctrlKey || e.metaKey || end < 0) return
      if (e.target instanceof HTMLElement && e.target.matches('input,select,textarea,[contenteditable]')) return
      switch (e.key) {
        case 'ArrowLeft': previous(); break
        case 'ArrowRight': go(ply + 1); break
        case 'ArrowUp': case 'Home': go(0); break
        case 'ArrowDown': case 'End': go(end); break
        case 'Escape': if (variation.length) go(returnPly.current); break
        default: return
      }
      e.preventDefault()
    }
    window.addEventListener('keydown', key)
    return () => window.removeEventListener('keydown', key)
  })

  if (!position) return <p role="alert">The game contains an invalid move or starting position.</p>
  function play(uci: string) {
    const next = advance(position.fen, uci)
    if (!variation.length && positions[ply + 1]?.uci === next.uci) go(ply + 1)
    else {
      if (!variation.length) returnPly.current = ply
      setVariation([...variation, next])
    }
  }

  const other = orientation === 'white' ? 'black' : 'white'
  function player(side: 'white' | 'black') {
    const accuracy = review?.accuracy?.[side]
    const lastPly = positions[ply].turn === side[0] ? ply : ply - 1
    const seconds = !variation.length && lastPly > 0 ? game.clocks?.[lastPly - 1] : null
    return <div className="player"><i className={'piece-dot ' + side}/>{game[side]}
      <small>{side === 'white' ? game.white_elo : game.black_elo}</small>
      {accuracy != null && <span title="Accuracy">{accuracy.toFixed(1)}%</span>}
      {seconds != null && <time aria-label={side + ' remaining time'} dateTime={'PT' + seconds + 'S'}>
        {clockText(seconds)}
      </time>}
    </div>
  }
  const best = detail?.best && detail.best !== detail.uci && ply > 0
    ? advance(positions[ply - 1].fen, detail.best) : undefined
  return <div className="game-replay">
    <div className="replay-board">
      {player(other)}
      <div className="review-board-position">
        <Board fen={position.fen} orientation={orientation} settings={settings} lastMove={position.uci || undefined} onMove={play}/>
        {!variation.length && detail && <MoveEffects key={ply} move={detail} orientation={orientation} settings={settings}/>}
      </div>
      {player(orientation)}
      <div className="game-nav">
        <button aria-label="First position" disabled={!ply && !variation.length} onClick={() => go(0)}><ChevronFirst/></button>
        <button aria-label="Previous move" disabled={!ply && !variation.length} onClick={previous}><ChevronLeft/></button>
        <button aria-label="Next move" disabled={ply === end} onClick={() => go(ply + 1)}><ChevronRight/></button>
        <button aria-label="Last move" disabled={ply === end && !variation.length} onClick={() => go(end)}><ChevronLast/></button>
        <button aria-label="Flip board" onClick={() => flip(other)}><ArrowDownUp/></button>
        {positions[0].fen === DEFAULT_POSITION && <button title="Open position in Analysis" aria-label="Analyze position"
          onClick={() => onAnalyze([...game.moves.slice(0, ply), ...variation.map(p => p.uci)])}><Microscope/></button>}
      </div>
    </div>
    <div className="card replay-panel">
      {review?.moves.length ? <ReviewSummary game={game} review={review} positions={positions} go={go} ply={ply}/>
        : <h2>{game.opening || 'Game review'}</h2>}
      {review?.status === 'done' ? <details className="review-options">
        <summary>Stockfish · depth {review.depth} · {review.rules === 'chesscom' ? 'Chess.com' : 'Lichess'}-style labels</summary>
        {children}
      </details> : children}
      {review && <div className="game-highlights">
        {(['brilliant', 'great', 'inaccuracy', 'mistake', 'miss', 'blunder'] as const).map(label => {
          const matches = review.moves.filter(m => m.label === label)
          if (!matches.length) return null
          const target = matches.find(m => m.ply > ply) ?? matches[0]
          return <button key={label} data-label={label} onClick={() => go(target.ply)}
            title={'Jump to next ' + label}>{label} · {matches.length}</button>
        })}
      </div>}
      <div className="game-feedback" aria-live="polite">
        {variation.length ? <><b>Variation · {variation.map(p => p.san).join(' ')}</b>
          <button onClick={() => go(returnPly.current)}>Return to game</button></>
          : detail ? <>
            <strong>{detail.san} <MoveBadge label={detail.label}/> · {detail.label}</strong>
            <span>{score(detail.before)} → {score(detail.after)}</span>
            {best && <button onClick={() => { returnPly.current = ply; setPly(ply - 1); setVariation([best]) }}>Try {best.san}</button>}
            {detail.idea && <MoveOrder move={detail} positions={positions}/>}
          </> : <span>{ply ? position.san : 'Starting position'} · Select a move or use ← →</span>}
      </div>
      <div className="review-moves">
        {positions.slice(1).map((p, i) => {
          const move = review?.moves[i]
          return <button key={i} style={{ gridColumn: p.turn === 'w' ? 1 : 2 }}
            ref={ply === i + 1 ? current : null} aria-current={ply === i + 1} onClick={() => go(i + 1)}>
            <small>{p.number}{p.turn === 'w' ? '.' : '…'}</small>{p.san}
            {hasIdeaBadge(move) && <Lightbulb className="idea-badge" size={16} aria-label="Move order idea"/>}
            {move && <MoveBadge label={move.label}/>}
          </button>
        })}
      </div>
    </div>
  </div>
}
