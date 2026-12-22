import { useEffect, useMemo, useRef, useState } from 'react'
import type { ApiClient, Color, LineDetail, OpeningDetail, OpeningSummary, StartRequest, StartResponse } from '../api'
import { LinePlayback, type Position } from '../components/LinePlayback'
import { LineTree } from '../components/LineTree'
import { branches, movesOf, notation, OpeningIndex } from '../training/catalog'
import { Favorites, type PickerProfile } from '../training/Favorites'
import { FavoriteButton } from '../components/FavoriteButton'
import type { TrainingNames } from '../training/types'
import './picker.css'

interface OpeningPickerProps {
  initialSelection?: { openingId: string; lineId?: string }
  profile?: PickerProfile
  api: ApiClient
  active: boolean
  onStart: (session: StartResponse, settings: StartRequest, names: TrainingNames) => void
  onColorChange: (color: Color) => void
  onPreview: (position: Position | undefined) => void
}

export function OpeningPicker({ initialSelection, profile, api, active, onStart, onColorChange, onPreview }: OpeningPickerProps) {
  const [catalog, setCatalog] = useState<OpeningSummary[]>()
  const [onlyStars, setOnlyStars] = useState(false)
  const filter = onlyStars ? profile?.favorites : undefined
  const index = useMemo(() => catalog && new OpeningIndex(filter ? filter.filter(catalog) : catalog), [catalog, filter])
  const [opening, setOpening] = useState<OpeningDetail>()
  const [line, setLine] = useState<LineDetail>()
  const [hover, setHover] = useState<LineDetail>()
  const [group, setGroup] = useState<LineDetail[]>()
  const [branch, setBranch] = useState(0)
  const [fromBranch, setFromBranch] = useState(false)
  const [color, setColor] = useState<Color>('white')
  const [depth, setDepth] = useState(1)
  const [query, setQuery] = useState('')
  const [limit, setLimit] = useState(40)
  const tree = useRef<HTMLDivElement>(null)
  useEffect(() => {
    const box = tree.current
    const row = box?.querySelector<HTMLElement>('.line-choice[aria-pressed=true]')
    if (!box || !row) return
    const top = row.getBoundingClientRect().top - box.getBoundingClientRect().top
    if (top < 0 || top + row.offsetHeight > box.clientHeight) {
      box.scrollTop += top - (box.clientHeight - row.offsetHeight) / 2
    }
  }, [line])
  const [starting, setStarting] = useState(false)
  const [error, setError] = useState('')
  const selection = useRef(0)
  const requested = useRef(initialSelection)
  const variations = useMemo(() => {
    const groups = new Map<string, LineDetail[]>()
    for (const item of opening?.lines ?? []) {
      if (filter && opening && !filter.includes(opening.id, item)) continue
      const key = item.variation ?? 'Main line'
      if (!groups.has(key)) groups.set(key, [])
      groups.get(key)!.push(item)
    }
    return groups
  }, [opening, filter])
  const variation = line?.variation ?? 'Main line'
  const lines = variations.get(variation) ?? []
  const matches = useMemo(() => index?.search(query) ?? [], [query, index])
  const startPly = fromBranch ? branch : 0

  function choose(next: LineDetail, ply = next.variation_ply, scope?: LineDetail[]) {
    setLine(next)
    setHover(undefined)
    setDepth(next.moves)
    const shortest = scope ? Math.min(...scope.map(l => l.moves)) : next.moves
    setBranch(ply < shortest ? ply : 0)
    setFromBranch(false)
    setGroup(scope)
    setError('')
  }

  const [cleared, setCleared] = useState(false)
  function clearSelection() {
    selection.current++
    requested.current = undefined
    setCleared(true)
    setQuery('')
    setError('')
    setOpening(undefined)
    setHover(undefined)
    setGroup(undefined)
    setLine(undefined)
    setBranch(0)
    setDepth(1)
    setFromBranch(false)
    onPreview(undefined)
  }

  async function load(id: string, lineId?: string) {
    setCleared(false)
    const ticket = ++selection.current
    setQuery('')
    setError('')
    setLine(undefined)
    setOpening(undefined)
    onPreview(undefined)
    try {
      const detail = await api.getOpening(id)
      if (ticket !== selection.current) return
      setOpening(detail)
      const available = detail.lines.filter(item => !filter || filter.includes(id, item))
      const target = available.find(item => item.id === lineId) ?? available[0]
      if (target) choose(target)
    } catch {
      if (ticket === selection.current) setError('Could not load lines. Select an opening to try again.')
    }
  }

  useEffect(() => {
    let mounted = true
    api.getOpenings().then(items => {
      if (!mounted) return
      setCatalog(items)
    }).catch(() => { if (mounted) setError('Could not load openings. Check the server and reload.') })
    return () => { mounted = false; selection.current++ }
  }, [api])

  useEffect(() => {
    if (!index || cleared) return
    const items = index.openings
    const targetLine = requested.current
    if (targetLine) {
      requested.current = undefined
      if (items.some(o => o.id === targetLine.openingId && (!targetLine.lineId || o.lines.some(l => l.id === targetLine.lineId)))) {
        void load(targetLine.openingId, targetLine.lineId)
        return
      }
    }
    const current = items.find(o => o.id === opening?.id)
    const target = current ?? items.find(o => o.id === 'french-defense') ?? items[0]
    if (target) {
      const match = target.lines.find(l => l.id === line?.id) ?? target.lines.find(l => l.variation === 'Advance Variation')
      void load(target.id, match?.id)
    } else {
      selection.current++
      setOpening(undefined)
      setLine(undefined)
      setQuery('')
      onPreview(undefined)
    }
  }, [index])

  async function start() {
    if (!opening || !line) return
    const settings = { opening_id: opening.id, line_id: line.id, color, depth, start_ply: startPly }
    setStarting(true)
    setError('')
    try {
      onStart(await api.startTraining(settings), settings, {
        opening: opening.name, line: line.name, prefix: line.uci.slice(0, startPly),
        group: group && { ...opening, lines: group },
      })
    } catch (reason) {
      setError(reason instanceof Error ? reason.message : 'Could not start training.')
    } finally { setStarting(false) }
  }

  return <fieldset className="picker" disabled={starting}>
    <div className="setup-title"><h2 className="picker__title">Training setup</h2>
      <button className="group-link" type="button" onClick={clearSelection}>Clear</button>
      {profile && <label><input type="checkbox" checked={onlyStars}
        onChange={event => setOnlyStars(event.target.checked)}/> Favorites only</label>}
    </div>
    {filter && !index?.openings.length && <p className="empty-stars">No favorites yet. Turn off the filter and select a star.</p>}
    {(!filter || !!index?.openings.length) && <>
    <div className="catalog-search" onBlur={event => {
      if (!event.currentTarget.contains(event.relatedTarget)) setQuery('')
    }}>
      <input type="search" aria-label="Search openings" placeholder="Search by name or moves, e.g. e4 e6"
        value={query} onChange={event => { setQuery(event.target.value); setLimit(40) }}
        onKeyDown={event => { if (event.key === 'Escape') setQuery('') }}/>
      {query.trim() && <div className="results">
        <small>{matches.length} matching lines</small>
        {matches.slice(0, limit).map(({ opening, line }) => <button key={opening.id + line.id}
          onClick={() => load(opening.id, line.id)}>
          {opening.name} · {line.name}<small>{line.pgn}</small>
        </button>)}
        {matches.length > limit && <button onClick={() => setLimit(limit + 40)}>Show more</button>}
      </div>}
    </div>
    <div className="picker-row">
      <div className="picker__field"><div className="picker__label"><label htmlFor="opening">Opening</label>
        {profile && opening && <FavoriteButton profile={profile} item={Favorites.opening(opening.id)} label="opening"/>}
      </div>
        <select id="opening" className="picker__select" value={opening?.id ?? ''} onChange={e => load(e.target.value)}>
          {!opening && <option disabled value="">{error || cleared ? 'Select opening' : 'Loading…'}</option>}
          {index?.openings.some(o => o.custom) && <optgroup label="My Repertoire">
            {index.openings.filter(o => o.custom).map(o => <option key={o.id} value={o.id}>{o.name}</option>)}
          </optgroup>}
          {index?.openings.filter(o => !o.custom).map(o => <option key={o.id} value={o.id}>{o.name}</option>)}
        </select>
      </div>
      <div className="picker__field"><div className="picker__label"><label htmlFor="variation">Variation</label>
        {profile && opening && <FavoriteButton profile={profile} item={Favorites.variation(opening.id, variation)} label="variation"/>}
      </div>
        <select disabled={!opening} id="variation" className="picker__select" value={variation} onChange={e => choose(variations.get(e.target.value)![0])}>
          {Array.from(variations, ([name, items]) =>
            <option key={name} value={name}>{name} ({items.length})</option>)}
        </select>
      </div>
    </div>
    {line && <>
      <div className="picker__field">
        <div className="picker__label">Line · {lines.length}
          {lines.length > 1 && <button className="group-link" onClick={() => choose(lines[0], line.variation_ply, lines)}>
            Practice all
          </button>}
        </div>
        <div ref={tree} className="tree-scroll" key={opening?.id + variation}>
          <LineTree nodes={branches(lines, line.variation_ply)} selected={line.id} choose={choose}
            hover={setHover} profile={profile} openingId={opening!.id} color={color}/>
        </div>
        {group && <button className="group-link" onClick={() => choose(line, branch)}>
          Group selected · {group.length} lines ×
        </button>}
      </div>
      <LinePlayback key={line.id} line={line} hover={hover} show={onPreview} active={active}/>
    </>}
    <div className="picker-row">
      <div className="picker__field">
        <span className="picker__label">Your color</span>
        <div className="picker__colors">
          {(['white','black'] as const).map(c => <button key={c} aria-pressed={color === c}
            className={color === c ? 'picker__color is-active' : 'picker__color'}
            onClick={() => { setColor(c); onColorChange(c) }}>{c === 'white' ? 'White' : 'Black'}</button>)}
        </div>
      </div>
      <label className="picker__field">
        <span className="picker__label">Depth <span className="picker__depth-value">{depth}</span></span>
        <input className="picker__depth" type="range" min={startPly + 1} max={line?.moves ?? 1}
          value={depth} onChange={event => setDepth(Number(event.target.value))}/>
      </label>
    </div>
    {line && branch > 0 && <label className="branch-start">
      <input type="checkbox" checked={fromBranch} onChange={e => {
        setFromBranch(e.target.checked)
        if (e.target.checked) setDepth(Math.max(depth, branch + 1))
      }}/>
      Start from variation · after {notation(branch - 1, movesOf(line)[branch - 1])}
    </label>}
    <button className="picker__start" disabled={!line || starting} onClick={start}>Start training</button>
    </>}
    {error && <p className="picker__error" role="alert">{error}</p>}
  </fieldset>
}
