import type { CSSProperties } from 'react'
import { ChevronRight, GitFork, Medal, Pin, Play, Sparkles } from 'lucide-react'
import type { GameReview, ReviewedMove, SavedGame } from '../api/GamesApiClient'
import type { Color } from '../api'
import type { Position } from './review'
import { MoveBadge } from './MoveLabels'
import { ReviewGraph } from './ReviewGraph'
import './reviewSummary.css'

type Label = ReviewedMove['label']
const COUNTED: Label[] = ['brilliant', 'great', 'best', 'excellent', 'good', 'book', 'inaccuracy', 'mistake', 'miss', 'blunder']
const KEY: Label[] = ['brilliant', 'great', 'miss', 'mistake', 'blunder']
const SIDES: Color[] = ['white', 'black']
const MAX_MOMENTS = 6

function resultTitle(game: SavedGame) {
  if (game.result === '1/2-1/2') return 'Draw'
  if (game.result !== '1-0' && game.result !== '0-1') return 'Game review'
  const winner = game.result === '1-0' ? 'white' : 'black'
  if (!game.user_color) return winner === 'white' ? 'White won' : 'Black won'
  return winner === game.user_color ? 'You won' : 'You lost'
}

/** Accuracy colour: green when clean, amber in between, red when many chances were lost. */
function accuracyTone(value: number) {
  return value >= 85 ? 'high' : value >= 65 ? 'mid' : 'low'
}

export function ReviewSummary({ game, review, positions, ply, go }: {
  game: SavedGame; review: GameReview; positions: Position[]; ply: number; go: (ply: number) => void
}) {
  const side = (move: ReviewedMove): Color => positions[move.ply]?.turn === 'b' ? 'black' : 'white'
  const yours = (move: ReviewedMove) => !game.user_color || side(move) === game.user_color
  const relevant = review.moves.filter(yours)
  const awards = [
    { name: 'Brilliant move', icon: Sparkles, moves: relevant.filter(m => m.label === 'brilliant') },
    { name: 'Great move', icon: Medal, moves: relevant.filter(m => m.label === 'great') },
    { name: 'Fork', icon: GitFork, moves: relevant.filter(m => m.motifs?.some(t => t.kind === 'fork')) },
    { name: 'Pin', icon: Pin, moves: relevant.filter(m => m.motifs?.some(t => t.kind === 'pin')) },
  ].filter(item => item.moves.length)
  const moments = relevant.filter(m => KEY.includes(m.label))
  const next = moments.find(m => m.ply > ply) ?? moments[0]
  const counts = (label: Label, color: Color) => review.moves.filter(m => m.label === label && side(m) === color)
  const done = review.status === 'done'
  const players = { white: [game.white, game.white_elo], black: [game.black, game.black_elo] } as const
  const moveName = (move: ReviewedMove) => {
    const at = positions[move.ply]
    return at ? at.number + (at.turn === 'w' ? '. ' : '... ') + move.san : move.san
  }

  return <div className="review-summary">
    <div className="review-result">
      <small>{game.opening || 'Game review'}</small>
      <h2>{resultTitle(game)}</h2>
      {game.result && game.result !== '*' && <span>{game.result === '1/2-1/2' ? '½–½' : game.result}</span>}
    </div>

    <div className="review-players">
      {SIDES.map(color => {
        const [name, elo] = players[color]
        const accuracy = review.accuracy?.[color]
        return <div key={color} className="review-player" data-side={color}
          data-you={game.user_color === color || undefined}>
          <span className="review-piece" aria-hidden="true"/>
          <span className="review-name"><strong>{name}</strong>
            <small>{elo ?? 'Unrated'}{game.user_color === color ? ' · You' : ''}</small></span>
          {done && accuracy != null && <span className="review-accuracy" data-tone={accuracyTone(accuracy)}
            style={{ '--accuracy': accuracy } as CSSProperties} aria-label={`${color} accuracy ${accuracy}`}>
            <b>{accuracy.toFixed(1)}</b><small>Accuracy</small>
          </span>}
        </div>
      })}
    </div>

    <ReviewGraph moves={review.moves} positions={positions} ply={ply} go={go}/>

    {done && <>
      <button className="review-start" onClick={() => go(ply ? next?.ply ?? 1 : 1)}>
        <Play size={18} fill="currentColor"/>
        <span><strong>{ply ? 'Continue review' : 'Start review'}</strong>
          <small>{moments.length} key {moments.length === 1 ? 'moment' : 'moments'}
            {game.user_color ? ' in your play' : ' in this game'}</small></span>
        <ChevronRight size={18}/>
      </button>

      <table className="review-counts" aria-label="Move labels">
        <thead><tr><th>{game.white}</th><th/><th>{game.black}</th></tr></thead>
        <tbody>
          {COUNTED.map(label => {
            const [white, black] = SIDES.map(color => counts(label, color))
            if (!white.length && !black.length && !KEY.includes(label)) return null
            const cell = (moves: ReviewedMove[], color: Color) => <td data-side={color}>
              {moves.length
                ? <button data-label={label} aria-label={`${label} by ${color}: ${moves.length}`}
                  onClick={() => go((moves.find(m => m.ply > ply) ?? moves[0]).ply)}>{moves.length}</button>
                : <span>0</span>}
            </td>
            return <tr key={label} data-label={label} data-empty={!white.length && !black.length || undefined}>
              {cell(white, 'white')}
              <th scope="row"><MoveBadge label={label}/><span>{label}</span></th>
              {cell(black, 'black')}
            </tr>
          })}
        </tbody>
      </table>

      {!!moments.length && <section className="review-moments" aria-label="Key moments">
        <h3>Key moments</h3>
        <ol>
          {moments.slice(0, MAX_MOMENTS).map(move => <li key={move.ply}>
            <button data-label={move.label} aria-current={move.ply === ply || undefined} onClick={() => go(move.ply)}>
              <MoveBadge label={move.label}/>
              <span><strong>{moveName(move)}</strong><small>{move.label}</small></span>
              <ChevronRight size={16}/>
            </button>
          </li>)}
        </ol>
        {moments.length > MAX_MOMENTS && <small className="review-more">
          +{moments.length - MAX_MOMENTS} more on the graph</small>}
      </section>}

      {!!awards.length && <div className="review-medals" aria-label="Medals">
        {awards.map(({ name, icon: Icon, moves }) => <button key={name}
          onClick={() => go((moves.find(m => m.ply > ply) ?? moves[0]).ply)}>
          <span><Icon size={18}/></span>{name}<small>×{moves.length}</small>
        </button>)}
      </div>}
    </>}
  </div>
}
