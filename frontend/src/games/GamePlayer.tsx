import { material, Material } from '../components/Material'
import { ReviewEvaluation } from './ReviewEvaluation'
import { BoardWorkspace } from '../components/BoardWorkspace'
import { useEffect, useMemo, useState } from 'react'
import type { AnalysisApiClient } from '../api'
import type { ReviewPosition } from '../analysis/reviewTree'
import { useReviewLine } from './useReviewLine'
import { TryLine } from './TryLine'
import { ArrowLeft, ArrowDownUp, ChevronFirst, ChevronLast, ChevronLeft, ChevronRight, Microscope } from 'lucide-react'
import type { GamesApiClient, ReviewOptions, SavedGame, GameReview } from '../api/GamesApiClient'
import type { Settings } from '../settings'
import { Board } from '../components/Board'
import { MoveTable } from '../components/MoveTable'
import { ReviewGraph } from './ReviewGraph'
import { ReviewSummary } from './ReviewSummary'
import { ReviewControls } from './ReviewControls'
import { useGameReview } from './useGameReview'
import { advance, clockText, replay, running, score, statusText, type Position } from './review'
import { MoveBadge } from './MoveLabels'
import { MoveEffects } from './MoveEffects'
import { Lightbulb } from 'lucide-react'
import { hasIdeaBadge, MoveOrder } from './MoveOrder'

interface Props {
  api: GamesApiClient & AnalysisApiClient
  active: boolean
  id: string
  settings: Settings
  options: ReviewOptions
  change: (options: ReviewOptions) => void
  back: () => void
  onAnalyze: (position: ReviewPosition) => void
}

export function GamePlayer(props: Props) {
  const { game, review, error, reload, start, starting } = useGameReview(props.api, props.id)
  const status = review ?? game?.review
  const pending = running(status)
  // The game summary only has progress. Wait for the saved options before allowing a takeover.
  const options = pending && review ? { depth: review.depth, rules: review.rules } : props.options
  return <section className="games-page">
    <div className="heading"><button className="back" onClick={props.back}><ArrowLeft size={17}/> My games</button>
      {game && <span>{game.white} vs {game.black} · {game.result}</span>}
    </div>
    {error && <div role="alert">{error}<button onClick={reload}>Reload</button></div>}
    {!game && !error && <p>Loading game…</p>}
    {game && <Replay key={game.id} api={props.api} active={props.active} game={game} review={review} settings={props.settings} onAnalyze={props.onAnalyze}>
      <ReviewControls options={options} change={props.change} resume={pending}
        busy={starting || (pending && !review)} onStart={() => start(options)}
        label={starting ? 'Starting…' : pending ? statusText(status) : status?.status === 'done' ? 'Review again' : 'Review game'}/>
      {pending && <progress aria-label="Review progress" max={1} value={status!.progress}/>}
      {status?.status === 'failed' && <p role="alert">Review stopped. Check Stockfish and try again.</p>}
    </Replay>}
  </section>
}

function Replay({ api, active, game, review, settings, onAnalyze, children }: Pick<Props, 'settings' | 'onAnalyze' | 'api' | 'active'> & {
  game: SavedGame; review?: GameReview; children: React.ReactNode
}) {
  const positions = useMemo(() => {
    try { return replay(game) } catch { return [] }
  }, [game])
  const [ply, setPly] = useState(0)
  const line = useReviewLine(api, active, settings.engine.enabled, settings.engine.depth)
  const { branch, seek } = line
  const [orientation, flip] = useState(game.user_color ?? 'white')
  const [stepping, setStepping] = useState(false)
  const summary = review?.status === 'done' && review.moves.length > 0 && !stepping
  const end = positions.length - 1
  const position = branch?.moves[branch.cursor - 1] ?? positions[ply]
  const detail = review?.moves[ply - 1]
  const [forward, setForward] = useState(false)
  const saved = ply === 0 ? review?.moves[0]?.before : detail?.after
  const showBar = settings.engine.evalBar && (!!review?.moves.length || !!branch)

  function go(index: number, animate = false) {
    setForward(animate && !branch && index === ply + 1 && index <= end)
    setStepping(true)
    line.clear()
    setPly(Math.max(0, Math.min(end, index)))
  }
  const step = branch?.cursor ?? ply
  const limit = line.limit ?? end
  const jump = branch ? seek : (index: number) => go(index, true)

  useEffect(() => {
    if (!active) return
    function key(e: KeyboardEvent) {
      if (e.defaultPrevented || e.altKey || e.ctrlKey || e.metaKey || end < 0) return
      if (e.target instanceof HTMLElement && e.target.matches('input,select,textarea,[contenteditable]')) return
      switch (e.key) {
        case 'ArrowLeft': jump(step - 1); break
        case 'ArrowRight': jump(step + 1); break
        case 'ArrowUp': case 'Home': jump(0); break
        case 'ArrowDown': case 'End': jump(limit); break
        case 'Escape': if (branch) go(branch.returnPly); break
        default: return
      }
      e.preventDefault()
    }
    window.addEventListener('keydown', key)
    return () => window.removeEventListener('keydown', key)
  })

  const inventory = useMemo(() => material(positions[0]?.fen ?? '',
    positions.slice(1, ply + 1).concat(branch?.moves.slice(0, branch.cursor) ?? [])), [positions, ply, branch])

  if (!position) return <p role="alert">The game contains an invalid move or starting position.</p>
  function play(uci: string) {
    setStepping(true)
    const next = advance(position.fen, uci)
    if (!branch && positions[ply + 1]?.uci === next.uci) go(ply + 1, true)
    else line.play(next, ply)
  }

  const other = orientation === 'white' ? 'black' : 'white'
  function player(side: 'white' | 'black') {
    const accuracy = review?.accuracy?.[side]
    const lastPly = positions[ply].turn === side[0] ? ply : ply - 1
    const seconds = !branch && lastPly > 0 ? game.clocks?.[lastPly - 1] : null
    return <div className="player"><i className={'piece-dot ' + side}/><div className="player-name">{game[side]}</div>
      <small>{side === 'white' ? game.white_elo : game.black_elo}</small>
      <Material data={inventory} side={side}/>
      {accuracy != null && <span title="Accuracy">{accuracy.toFixed(1)}%</span>}
      {seconds != null && <time aria-label={side + ' remaining time'} dateTime={'PT' + seconds + 'S'}>
        {clockText(seconds)}
      </time>}
    </div>
  }
  const best = detail?.best && detail.best !== detail.uci && ply > 0
    ? advance(positions[ply - 1].fen, detail.best) : undefined
  return <BoardWorkspace name="review">
  <div className="game-replay" data-evaluation={showBar}>
    <div className="replay-board">
      {player(other)}
      <div className="review-board-position">
        {showBar && <ReviewEvaluation api={api} orientation={orientation} engine={settings.engine}
          active={active} fen={position.fen} saved={saved} branch={branch}/>}
        <Board fen={position.fen} orientation={orientation} settings={settings} lastMove={position.uci || undefined}
          hint={settings.engine.enabled ? branch?.moves[step]?.uci : undefined} onMove={play}/>
        {!branch && detail && <MoveEffects forward={forward} key={ply} move={detail} orientation={orientation} settings={settings}/>}
      </div>
      {player(orientation)}
    </div>
    <div className={'card replay-panel' + (summary ? '' : ' replay-steps')}>
      {summary ? <>
        <ReviewSummary game={game} review={review} positions={positions} go={go} ply={ply}/>
        <details className="review-options">
          <summary>Stockfish · depth {review.depth} · {review.rules === 'chesscom' ? 'Chess.com' : 'Lichess'}-style labels</summary>
          {children}
        </details>
      </> : <>
        <div className="review-context">
          {!branch && <>
            {review?.status === 'done' && review.moves.length ?
              <button className="back" aria-label="Summary" onClick={() => { line.clear(); setStepping(false) }}>
                <ArrowLeft size={16}/> Summary
              </button> : <><h2>{game.opening || 'Game review'}</h2>{children}</>}
            {review && <div className="game-highlights">
              {(['brilliant', 'great', 'inaccuracy', 'mistake', 'miss', 'blunder'] as const).map(label => {
                const matches = review.moves.filter(m => m.label === label)
                if (!matches.length) return null
                const target = matches.find(m => m.ply > ply) ?? matches[0]
                return <button key={label} data-label={label} onClick={() => go(target.ply)}
                  title={'Jump to next ' + label}>{label} · {matches.length}</button>
              })}
            </div>}
          </>}
          <div className="game-feedback" aria-live="polite">
            {branch ? <TryLine branch={branch} seek={seek} close={() => go(branch.returnPly)} enabled={settings.engine.enabled}/>
              : detail ? <>
                <strong><MoveBadge label={detail.label}/> {detail.san} · <span>{detail.label}</span></strong>
                <span>{score(detail.before)} → {score(detail.after)}</span>
                {best && <button onClick={() => { setPly(ply - 1); line.play(best, ply) }}>Try {best.san}</button>}
                {detail.idea && <MoveOrder move={detail} positions={positions}/>}
              </> : <span>{ply ? position.san : 'Starting position'} · Select a move or use ← →</span>}
          </div>
        </div>
        <MoveTable startFen={positions[0].fen} moves={positions.slice(1).map(p => p.san)} ply={ply}
          onSelect={go} badge={i => {
            const move = review?.moves[i]
            return move && settings.showMoveLabels && <>
              {hasIdeaBadge(move) && <Lightbulb className="idea-badge" size={16} aria-label="Move order idea"/>}
              {!['good', 'excellent', 'best'].includes(move.label) && <MoveBadge label={move.label}/>}
            </>
          }}/>
        {!!review?.moves.length && <ReviewGraph moves={review.moves} positions={positions} ply={ply} go={go}/>}
        <div className="game-nav">
          <button aria-label="First position" disabled={!step} onClick={() => jump(0)}><ChevronFirst/></button>
          <button aria-label="Previous move" disabled={!step} onClick={() => jump(step - 1)}><ChevronLeft/></button>
          <button aria-label="Next move" disabled={step === limit} onClick={() => jump(step + 1)}><ChevronRight/></button>
          <button aria-label="Last move" disabled={step === limit} onClick={() => jump(limit)}><ChevronLast/></button>
          <button aria-label="Flip board" onClick={() => flip(other)}><ArrowDownUp/></button>
          <button title="Open position in Analysis" aria-label="Analyze position"
            onClick={() => onAnalyze({ startFen: positions[0].fen, moves: game.moves, ply,
              variation: branch?.moves.slice(0, branch.visited).map(p => p.uci) ?? [],
              cursor: branch?.cursor ?? 0 })}><Microscope/></button>
        </div>
      </>}
    </div>
  </div>
  </BoardWorkspace>
}
