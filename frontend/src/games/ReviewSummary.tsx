import { ChevronRight, GitFork, Medal, Pin, Sparkles, Trophy } from 'lucide-react'
import type { GameReview, SavedGame } from '../api/GamesApiClient'
import type { Position } from './review'
import { ReviewGraph } from './ReviewGraph'
import './reviewSummary.css'

function resultTitle(game: SavedGame) {
  if (game.result === '1/2-1/2') return 'Draw'
  if (game.result !== '1-0' && game.result !== '0-1') return 'Game review'
  const winner = game.result === '1-0' ? 'white' : 'black'
  if (!game.user_color) return winner === 'white' ? 'White won' : 'Black won'
  return winner === game.user_color ? 'You won' : 'You lost'
}

export function ReviewSummary({ game, review, positions, ply, go }: {
  game: SavedGame; review: GameReview; positions: Position[]; ply: number; go: (ply: number) => void
}) {
  const relevant = review.moves.filter(move => !game.user_color ||
    positions[move.ply]?.turn === (game.user_color === 'white' ? 'w' : 'b'))
  const awards = [
    { name: 'Brilliant move', icon: Sparkles, moves: relevant.filter(m => m.label === 'brilliant') },
    { name: 'Great move', icon: Medal, moves: relevant.filter(m => m.label === 'great') },
    { name: 'Fork', icon: GitFork, moves: relevant.filter(m => m.motifs?.some(t => t.kind === 'fork')) },
    { name: 'Pin', icon: Pin, moves: relevant.filter(m => m.motifs?.some(t => t.kind === 'pin')) },
  ].filter(item => item.moves.length)
  const moments = relevant.filter(m => ['brilliant', 'great', 'mistake', 'blunder', 'miss'].includes(m.label))
  const next = moments.find(m => m.ply > ply) ?? moments[0]
  return <>
    <div className="review-result">
      <small>{game.opening || 'Game review'}</small>
      <h2>{resultTitle(game)}</h2>
      {game.result && game.result !== '*' && <span>{game.result === '1/2-1/2' ? '½–½' : game.result}</span>}
    </div>
    <ReviewGraph moves={review.moves} positions={positions} ply={ply} go={go}/>
    {review.status === 'done' && <>
      {next && <button className="review-jump" onClick={() => go(next.ply)}>
        <Trophy size={22}/><span><strong>{ply ? 'Next key move' : 'Review your game'}</strong>
          <small>{moments.length} key {moments.length === 1 ? 'moment' : 'moments'}{game.user_color ? ' in your play' : ' in this game'}</small>
        </span><ChevronRight size={18}/>
      </button>}
      {!!awards.length && <div className="review-medals" aria-label="Medals">
        {awards.map(({ name, icon: Icon, moves }) => <button key={name}
          onClick={() => go((moves.find(m => m.ply > ply) ?? moves[0]).ply)}>
          <span><Icon size={18}/></span>{name}<small>×{moves.length}</small>
        </button>)}
      </div>}
    </>}
  </>
}
