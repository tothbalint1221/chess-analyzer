import { useState } from 'react'
import { DEFAULT_POSITION } from 'chess.js'
import { ApiError, type AnalysisApiClient } from '../api'
import { importAnalysis } from './importAnalysis'
import { ROOT, type MoveTree } from './moveTree'

import type { Panel } from '../components/useAppHistory'
interface Snapshot {
  tree: MoveTree
  current: string
  engineBase?: string
}

export function useAnalysisWorkspace(api: AnalysisApiClient, live: Snapshot, restore: (state: Snapshot) => void,
  panel: Panel, setPanel: (next: Panel) => void) {
  const [previous, setPrevious] = useState<Panel>('menu')
  const [branches, setBranches] = useState<Snapshot[]>([])
  const [index, setIndex] = useState(0)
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
    const copy = branches.slice()
    copy[index] = live
    setBranches(copy)
    setIndex(next)
    restore(copy[next])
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
          const copy = branches.slice()
          copy[index] = live
          setIndex(copy.length)
          setBranches([...copy, next])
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
    setBranches([])
    setIndex(0)
    open(target)
  }

  return { panel, open, back: () => open(previous), load, busy, error, notice, reset, index, branches, switchTo }
}
