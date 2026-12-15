import { CircleCheck } from 'lucide-react'
import { FavoriteButton } from './FavoriteButton'
import { Favorites, type PickerProfile } from '../training/Favorites'
import type { Branch } from '../training/catalog'
import type { LineDetail } from '../api'

interface TreeProps {
  nodes: Branch[]
  profile?: PickerProfile
  openingId: string
  color: string
  selected: string
  choose: (line: LineDetail, ply: number, group?: LineDetail[]) => void
  hover: (line?: LineDetail) => void
}

export function LineTree({ nodes, selected, choose, hover, profile, openingId, color }: TreeProps) {
  return <div className="line-tree">{nodes.map(node => {
    const line = node.lines[0]
    const sub = line.name.split(', ').slice(1).join(', ')
    const group = node.lines.filter(l => l.moves > node.ply)
    if (node.children.length) return <details key={line.id} open={node.lines.some(l => l.id === selected)}>
      <summary>{node.label} · {node.lines.length} lines</summary>
      {group.length > 1 && <button className="group-link" onClick={() => choose(group[0], node.ply, group)}>
        Select group ({group.length} continuations)
      </button>}
      <LineTree nodes={node.children} selected={selected} choose={choose} hover={hover} profile={profile} openingId={openingId} color={color}/>
    </details>
    return <div className="line-entry" key={line.id}>
      <button title={line.pgn} className="line-choice" aria-pressed={selected === line.id}
      onMouseEnter={() => hover(line)} onMouseLeave={() => hover()}
      onClick={() => choose(line, line.variation_ply)}>
      <span>{node.label}{sub && ' · ' + sub}</span>{profile?.checked(openingId, line.id, color) && <CircleCheck className="earned" aria-label="Mastered" size={16}/>}
      <small>{line.moves}</small>
    </button>
      {profile && <FavoriteButton profile={profile} item={Favorites.line(openingId, line.id)} label={node.label}/>}
    </div>
  })}</div>
}
