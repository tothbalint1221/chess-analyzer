import { useEffect, useState } from 'react'
import { ArrowLeft, Bookmark, Trash2 } from 'lucide-react'
import { BrowserAnalysisRepository, type AnalysisRepository, type SavedAnalysis, type Snapshot } from './AnalysisRepository'

const repository: AnalysisRepository = new BrowserAnalysisRepository()

export function SavedAnalyses({ positions, index, active, save, resume, back, forget }: {
  positions: Snapshot[]
  index: number
  active?: SavedAnalysis
  save: (item: SavedAnalysis) => void
  resume: (item: SavedAnalysis) => void
  back: () => void
  forget: () => void
}) {
  const [items, setItems] = useState<SavedAnalysis[]>([])
  const [name, setName] = useState(active?.name ?? '')
  const [error, setError] = useState('')
  useEffect(() => {
    try { setItems(repository.list()) }
    catch { setError('Cannot read saved analyses in this browser.') }
  }, [])

  function store(copy: boolean) {
    if (!name.trim()) return
    try {
      const item = { id: !copy && active ? active.id : crypto.randomUUID(),
        name: name.trim(), positions, index, updated: Date.now() }
      repository.save(item)
      save(item)
    } catch { setError('Could not save. Check browser storage and available space.') }
  }

  function remove(item: SavedAnalysis) {
    if (!window.confirm('Delete “' + item.name + '” from this browser?')) return
    try {
      repository.remove(item.id)
      setItems(items.filter(row => row.id !== item.id))
      if (item.id === active?.id) forget()
    } catch { setError('Could not delete the saved analysis.') }
  }

  return <section className="saved-analyses">
    <button className="back" onClick={back}><ArrowLeft size={16}/> Back</button>
    <h2>Saved analyses</h2>
    <small>Stored only in this browser, including variations and custom positions.</small>
    <form onSubmit={event => { event.preventDefault(); store(false) }}>
      <input aria-label="Analysis name" placeholder="Name this analysis" maxLength={100} value={name}
        onChange={event => setName(event.target.value)}/>
      <button className="primary" disabled={!name.trim()}>{active ? 'Update' : 'Save'}</button>
      {active && <button type="button" disabled={!name.trim()} onClick={() => store(true)}>Save a copy</button>}
    </form>
    {error && <span role="alert">{error}</span>}
    {!items.length && !error && <p>No saved analyses yet.</p>}
    {items.map(item => <div key={item.id}>
      <button aria-label={'Open ' + item.name} onClick={() => resume(item)}>
        <Bookmark size={18}/><span>{item.name}<small>{new Date(item.updated).toLocaleString()}</small></span>
      </button>
      <button aria-label={'Delete ' + item.name} onClick={() => remove(item)}><Trash2 size={17}/></button>
    </div>)}
  </section>
}
