import { useEffect, useState } from 'react'
import { ChevronLeft, ChevronRight, History } from 'lucide-react'
import type { GamesApiClient, GameList, GameSummary, ReviewOptions } from '../api/GamesApiClient'
import type { Settings } from '../settings'
import { GameImportForm } from '../games/GameImportForm'
import { ReviewControls } from '../games/ReviewControls'
import { GamePlayer } from '../games/GamePlayer'
import type { ReviewPosition } from '../analysis/reviewTree'
import type { AnalysisApiClient } from '../api'
import { gameError, running, statusText } from '../games/review'
import './games.css'

const PAGE_SIZE = 25

function GameRow({ game, open }: { game: GameSummary; open: () => void }) {
  const date = game.played_at && new Date(game.played_at)
  return <button className="game-row" onClick={open}>
    <span className="game-players">{(['white', 'black'] as const).map(side =>
      <span key={side}><i className={'piece-dot ' + side}/>{game[side]}
        <small>{side === 'white' ? game.white_elo : game.black_elo}</small></span>)}</span>
    <span className="game-result">{game.result === '1/2-1/2' ? '½–½' : game.result}</span>
    <span className="game-meta">{game.time_class || 'PGN'}<small>{date && !isNaN(date.valueOf()) ? date.toLocaleDateString() : ''}</small></span>
    <span className="review-state" data-state={game.review?.status}>{statusText(game.review)}</span>
    <ChevronRight size={16}/>
  </button>
}

export function GamesPage({ api, settings, onAnalyze, navigation, active = true }: {
  navigation?: { selected?: string; select: (id?: string) => void }
  api: GamesApiClient & AnalysisApiClient
  active?: boolean
  settings: Settings
  onAnalyze: (position: ReviewPosition) => void
}) {
  const [offset, setOffset] = useState(0)
  const [version, reload] = useState(0)
  const [list, setList] = useState<GameList>()
  const [localGame, selectLocal] = useState<string>()
  const { selected, select } = navigation ?? { selected: localGame, select: selectLocal }
  const [overrides, change] = useState<ReviewOptions>()
  const options = overrides ?? { depth: settings.engine.depth, rules: settings.reviewRules }
  const [notice, setNotice] = useState('')
  const [problem, setProblem] = useState('')
  const [busy, setBusy] = useState(false)
  const [latest, setLatest] = useState<GameSummary>()

  function open(id: string) {
    select(id)
    window.scrollTo(0, 0)
  }

  useEffect(() => {
    if (selected) return
    let cancelled = false
    let timer: number | undefined
    async function refresh() {
      try {
        const data = await api.listGames(PAGE_SIZE, offset)
        if (cancelled) return
        setList(data)
        if (data.games.some(g => running(g.review))) timer = window.setTimeout(refresh, 2000)
      } catch (e) { if (!cancelled) setProblem(gameError(e)) }
    }
    void refresh()
    return () => { cancelled = true; window.clearTimeout(timer) }
  }, [api, offset, version, selected])

  function refresh(start: number) {
    setProblem('')
    setList(undefined)
    setOffset(start)
    reload(n => n + 1)
  }

  async function reviewPending() {
    setBusy(true)
    setProblem('')
    try {
      const { queued } = await api.reviewPending(options)
      setLatest(undefined)
      setNotice(queued ? queued + (queued === 1 ? ' game' : ' games') + ' queued for review.' : 'No new games to review.')
      refresh(0)
    } catch (e) { setProblem(gameError(e)) }
    finally { setBusy(false) }
  }

  if (selected) return <GamePlayer key={selected} id={selected} api={api} settings={settings} active={active}
    options={options} change={change} back={() => { select(undefined); refresh(offset) }} onAnalyze={onAnalyze}/>

  return <section className="games-page">
    <div className="heading"><h1>Games</h1></div>
    <div className="games-library">
      <GameImportForm api={api} onImport={result => {
        setNotice(result.imported + ' imported · ' + result.skipped + ' skipped')
        setLatest(result.games[0])
        refresh(0)
      }}/>
      <div className="card game-library">
        <h2>My games {list && <small>{list.total}</small>}</h2>
        {problem && <div role="alert">{problem} <button onClick={() => refresh(offset)}>Retry</button></div>}
        {notice && <div role="status">{notice}
          {latest && <button onClick={() => open(latest.id)}>Open game</button>}
        </div>}
        {!list && !problem && <p>Loading games…</p>}
        {list?.total === 0 && <div className="games-empty">
          <History size={36}/><h2>No games yet</h2><p>Import a game to replay it and review your moves with Stockfish.</p>
        </div>}
        {list && list.total > 0 && <>
          <ReviewControls options={options} change={change} busy={busy || list.total === list.games.length && list.games.every(g => g.review?.status === 'done' || running(g.review))}
            onStart={reviewPending} label="Review all new games"/>
          {list.games.map(game => <GameRow key={game.id} game={game} open={() => open(game.id)}/>)}
          {list.total > PAGE_SIZE && <div className="game-pagination">
            <button disabled={!offset} aria-label="Previous games" onClick={() => refresh(offset - PAGE_SIZE)}><ChevronLeft size={17}/></button>
            {offset + 1}–{offset + list.games.length} of {list.total}
            <button disabled={offset + PAGE_SIZE >= list.total} aria-label="Next games" onClick={() => refresh(offset + PAGE_SIZE)}><ChevronRight size={17}/></button>
          </div>}
        </>}
      </div>
    </div>
  </section>
}
