import { useRef, useState } from 'react'
import { BookmarkPlus, Check, Save } from 'lucide-react'
import type { Repertoire, RepertoireApiClient } from '../api'
import { exportLines } from '../analysis/repertoireTree'
import type { MoveTree } from '../analysis'

interface Props {
  api: RepertoireApiClient
  tree: MoveTree
  editing?: Repertoire
  onSaved: (item: Repertoire) => void
}

export function RepertoireSave({ api, tree, editing, onSaved }: Props) {
  const dialog = useRef<HTMLDialogElement>(null)
  const [lines, setLines] = useState<string[][]>([])
  const [name, setName] = useState('')
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState('')
  const [saved, setSaved] = useState<MoveTree>()

  function open() {
    setLines(exportLines(tree))
    setName(editing?.name ?? '')
    setError('')
    dialog.current?.showModal()
  }

  async function save() {
    if (!name.trim() || busy) return
    const input = { name: name.trim(), lines }
    setBusy(true)
    try {
      const result = editing ? await api.updateRepertoire(editing.id, input) : await api.createRepertoire(input)
      onSaved(result)
      setSaved(tree)
      dialog.current?.close()
    } catch (reason) {
      setError(reason instanceof Error ? reason.message : 'Could not save your repertoire.')
    } finally { setBusy(false) }
  }

  const tooLarge = lines.length > 200 || lines.some(line => line.length > 60)
  return <>
    <button className="save-repertoire" onClick={open} disabled={!tree.nodes.root.children.length}>
      {saved === tree && editing ? <><Check size={17}/> Saved</> :
        editing ? <><Save size={17}/> Save changes</> : <><BookmarkPlus size={17}/> Save repertoire</>}
    </button>
    <dialog ref={dialog} className="repertoire-dialog" aria-labelledby="repertoire-title"
      onCancel={event => { if (busy) event.preventDefault() }}>
      <form onSubmit={event => { event.preventDefault(); void save() }}>
        <h2 id="repertoire-title">{editing ? 'Edit repertoire' : 'Save repertoire'}</h2>
        <label>Name
          <input autoFocus required maxLength={60} value={name} disabled={busy}
            placeholder="My French Defense" onChange={event => setName(event.target.value)}/>
        </label>
        <p>{lines.length === 1 ? 'One line' : 'All ' + lines.length + ' lines'} from this analysis will be saved.
          {!editing && ' Your new repertoire will be added to favorites.'}</p>
        {tooLarge && <p role="alert">Keep up to 200 lines, each with at most 60 half-moves.</p>}
        {error && <p role="alert">{error}</p>}
        <div className="repertoire-actions">
          <button type="button" disabled={busy} onClick={() => dialog.current?.close()}>Cancel</button>
          <button className="primary" disabled={busy || tooLarge || !name.trim()}>{busy ? 'Saving…' : 'Save'}</button>
        </div>
      </form>
    </dialog>
  </>
}
