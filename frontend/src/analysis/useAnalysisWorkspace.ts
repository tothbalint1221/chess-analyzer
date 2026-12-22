import { useState } from 'react'
import { DEFAULT_POSITION } from 'chess.js'
import { ApiError, type AnalysisApiClient } from '../api'
import { importAnalysis } from './importAnalysis'
import { ROOT } from './moveTree'
import type { Snapshot, SavedAnalysis } from './AnalysisRepository'

import type { Panel } from '../components/useAppHistory'

export function useAnalysisWorkspace(api: AnalysisApiClient, live: Snapshot, restore: (state: Snapshot) => void,
  panel: Panel, setPanel: (next: Panel) => void) {
  const [previous, setPrevious] = useState<Panel>('menu')
  const [branches, setBranches] = useState<Snapshot[]>([])
  const [index, setIndex] = useState(0)
  const [saved, setSaved] = useState<SavedAnalysis>()
  const positions = branches.slice()
  positions[index] = live

  function resume(item: SavedAnalysis) {
    setSaved(item)
    setBranches(item.positions.length > 1 ? item.positions : [])
    setIndex(item.index)
    restore(item.positions[item.index])
    open('play')
  }
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState('')
  const [notice, setNotice] = useState('')

  function open(next: Panel) {
    setError('')
    setNotice('')
    setPrevious(panel)
    setPanel(next)
  }

  function switchTo(next: number) {
    if (next === index) return
    setBranches(positions)
    setIndex(next)
    restore(positions[next])
    open('play')
  }

  async function load(text: string) {
    if (busy) return
    setBusy(true)
    setError('')
    try {
      const parsed = await api.parseAnalysis(text)
      const tree = importAnalysis(parsed)
      const unchanged = !parsed.moves.length && tree.nodes[ROOT].fen === live.tree.nodes[live.current].fen
      if (!unchanged) {
        const next = { tree, current: ROOT }
        if (branches.length || live.current !== ROOT ||
          live.tree.nodes[ROOT].children.length || live.tree.nodes[ROOT].fen !== DEFAULT_POSITION) {
          setIndex(positions.length)
          setBranches([...positions, next])
        }
        restore(next)
      }
      open('play')
      if (parsed.has_more) setNotice('This PGN contains multiple games. Only the first was loaded.')
    } catch (reason) {
      setError(reason instanceof ApiError ? reason.detail : 'Could not load this position. Check the input and server connection.')
    } finally {
      setBusy(false)
    }
  }

  function reset(target: Panel) {
    setSaved(undefined)
    setBranches([])
    setIndex(0)
    open(target)
  }

  return { panel, previous, open, back: () => open(previous), load, busy, error, notice, reset, index, branches, switchTo,
    saved, setSaved, positions, resume }
}
