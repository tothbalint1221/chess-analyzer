import { useEffect, useState } from 'react'
import { BookMarked, GraduationCap, Pencil, Plus, Trash2 } from 'lucide-react'
import type { Repertoire, RepertoireApiClient } from '../api'

interface Props {
  api: RepertoireApiClient
  onEdit: (item?: Repertoire) => void
  onTrain: (id: string) => void
  onDeleted: (id: string) => void
}

export function RepertoirePage({ api, onEdit, onTrain, onDeleted }: Props) {
  const [items, setItems] = useState<Repertoire[]>()
  const [error, setError] = useState('')
  const [retry, setRetry] = useState(0)
  const [removing, setRemoving] = useState<string>()

  useEffect(() => {
    let active = true
    setError('')
    api.listRepertoires().then(list => {
      if (active) setItems(list)
    }).catch(() => { if (active) setError('Could not load your repertoires.') })
    return () => { active = false }
  }, [api, retry])

  async function remove(item: Repertoire) {
    if (!window.confirm('Delete “' + item.name + '” and all its lines? Your training stats will be kept.')) return
    setError('')
    setRemoving(item.id)
    try {
      await api.deleteRepertoire(item.id)
      setItems(current => current?.filter(entry => entry.id !== item.id))
      onDeleted(item.id)
    } catch { setError('Could not delete the repertoire. Try again.') }
    finally { setRemoving(undefined) }
  }

  return <section className="repertoires">
    <div className="heading">
      <h1>My Repertoire</h1>
      <button className="primary" onClick={() => onEdit()}><Plus size={18}/> New repertoire</button>
    </div>
    {error && <div role="alert" className="profile-warning">{error}
      {!items && <button onClick={() => setRetry(value => value + 1)}>Retry</button>}
    </div>}
    {!items && !error && <p>Loading repertoires…</p>}
    {items?.length === 0 && <div className="no-results">
      <BookMarked size={34}/>
      <h2>Save your first opening</h2>
      <p>Play both sides in Analysis. Step back to try a different reply, then save all branches together.</p>
    </div>}
    <div className="repertoire-list">{items?.map(item => <article key={item.id}>
      <div>
        <h2>{item.name}</h2>
        <p>{item.lines.length} {item.lines.length === 1 ? 'line' : 'lines'} · Updated {new Date(item.updated_at).toLocaleDateString()}</p>
      </div>
      <div className="repertoire-actions">
        <button disabled={!!removing} onClick={() => onTrain(item.id)} className="primary">
          <GraduationCap size={17}/> Train
        </button>
        <button disabled={!!removing} onClick={() => onEdit(item)}><Pencil size={16}/> Edit</button>
        <button disabled={!!removing} onClick={() => remove(item)} aria-label={'Delete ' + item.name} title="Delete">
          <Trash2 size={16}/>
        </button>
      </div>
    </article>)}</div>
  </section>
}
